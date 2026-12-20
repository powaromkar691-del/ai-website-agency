import { describe, expect, it, vi } from "vitest";
import {
  AIContentRefusedError,
  AIProviderRouter,
  AIProvidersExhaustedError,
  type ProviderConfiguration,
} from "./provider-router.js";

const providerConfigurations: ProviderConfiguration[] = [
  { name: "nvidia", baseUrl: "https://nvidia.example/v1", apiKey: "test-key", model: "nim-test", local: false },
  { name: "groq", baseUrl: "https://groq.example/v1", apiKey: "test-key", model: "groq-test", local: false },
  { name: "openrouter", baseUrl: "https://openrouter.example/v1", apiKey: "test-key", model: "router-test", local: false },
  { name: "freellm", baseUrl: "http://127.0.0.1:31415/v1", apiKey: "test-key", model: "local-test", local: true },
];

const request = {
  taskType: "research" as const,
  messages: [{ role: "user" as const, content: "Summarize verified facts." }],
};

function providerResponse(
  content: string,
  status = 200,
  headers: Record<string, string> = {},
) {
  return new Response(
    JSON.stringify({
      model: "test-model",
      choices: [{
        finish_reason: "stop",
        message: { content },
      }],
      usage: { prompt_tokens: 9, completion_tokens: 4 },
    }),
    { status, headers },
  );
}

describe("AIProviderRouter", () => {
  it("prefers FreeLLM and does not call paid providers when cost control is off", async () => {
    const urls: string[] = [];
    const router = new AIProviderRouter({
      configurations: providerConfigurations,
      paidProvidersAllowed: false,
      fetcher: async (input) => {
        urls.push(String(input));
        return providerResponse("local answer");
      },
      wait: async () => {},
    });

    const completion = await router.complete(request);

    expect(urls).toEqual(["http://127.0.0.1:31415/v1/chat/completions"]);
    expect(completion.actualProvider).toBe("freellm");
    expect(router.status().map((entry) => entry.priority)).toEqual([1, 2, 3, 4]);
    expect(router.status().map((entry) => entry.provider)).toEqual(["freellm", "nvidia", "openrouter", "groq"]);
    expect(router.status()[0].status).toBe("unknown");
    expect(router.status().slice(1).every((entry) => entry.status === "disabled_by_cost_policy")).toBe(true);
    expect(JSON.stringify(router.status())).not.toContain("test-key");
  });

  it("honors a requested provider when it is permitted", async () => {
    const urls: string[] = [];
    const router = new AIProviderRouter({
      configurations: providerConfigurations,
      paidProvidersAllowed: true,
      fetcher: async (input) => {
        urls.push(String(input));
        return providerResponse("requested provider answer");
      },
      wait: async () => {},
    });

    const completion = await router.complete({ ...request, requestedProvider: "groq" });

    expect(urls).toEqual(["https://groq.example/v1/chat/completions"]);
    expect(completion.actualProvider).toBe("groq");
  });

  it("falls back to FreeLLM when a requested paid provider is blocked", async () => {
    const urls: string[] = [];
    const router = new AIProviderRouter({
      configurations: providerConfigurations,
      paidProvidersAllowed: false,
      fetcher: async (input) => {
        urls.push(String(input));
        return providerResponse("free local answer");
      },
      wait: async () => {},
    });

    const completion = await router.complete({ ...request, requestedProvider: "openrouter" });

    expect(urls).toEqual(["http://127.0.0.1:31415/v1/chat/completions"]);
    expect(completion.actualProvider).toBe("freellm");
  });

  it("retries a rate-limited provider once, then falls back to FreeLLM", async () => {
    const urls: string[] = [];
    let nvidiaCalls = 0;
    const router = new AIProviderRouter({
      configurations: providerConfigurations,
      paidProvidersAllowed: true,
      fetcher: async (input) => {
        const url = String(input);
        urls.push(url);
        if (url.includes("nvidia")) {
          nvidiaCalls += 1;
          return providerResponse("", 429, { "retry-after": "0" });
        }
        return providerResponse("local answer");
      },
      wait: async () => {},
    });

    const completion = await router.complete({ ...request, requestedProvider: "nvidia" });

    expect(nvidiaCalls).toBe(2);
    expect(urls[2]).toContain("127.0.0.1:31415/v1/chat/completions");
    expect(completion.actualProvider).toBe("freellm");
    expect(completion.fallbackLevel).toBe(1);
    expect(completion.text).toBe("local answer");
  });

  it("does not retry a provider before its long Retry-After interval", async () => {
    const urls: string[] = [];
    const wait = vi.fn(async () => {});
    const router = new AIProviderRouter({
      configurations: providerConfigurations,
      paidProvidersAllowed: true,
      fetcher: async (input) => {
        const url = String(input);
        urls.push(url);
        return url.includes("nvidia")
          ? providerResponse("", 429, { "retry-after": "30" })
          : providerResponse("local fallback answer");
      },
      wait,
    });

    const completion = await router.complete({ ...request, requestedProvider: "nvidia" });

    expect(urls).toHaveLength(2);
    expect(urls[1]).toContain("127.0.0.1:31415");
    expect(wait).not.toHaveBeenCalled();
    expect(completion.actualProvider).toBe("freellm");
  });

  it("does not bypass provider safety refusals by failing over", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => new Response(
      JSON.stringify({
        choices: [{ finish_reason: "stop", message: { content: null, refusal: "request refused" } }],
      }),
      { status: 200 },
    ));
    const router = new AIProviderRouter({
      configurations: providerConfigurations,
      paidProvidersAllowed: true,
      fetcher,
      wait: async () => {},
    });

    await expect(router.complete(request)).rejects.toBeInstanceOf(AIContentRefusedError);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("rejects invalid application requests before any provider call", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const router = new AIProviderRouter({
      configurations: providerConfigurations,
      paidProvidersAllowed: true,
      fetcher,
    });

    await expect(router.complete({ taskType: "unknown", messages: [] })).rejects.toThrow();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("fails explicitly when no provider is configured", async () => {
    const router = new AIProviderRouter({
      configurations: [],
      paidProvidersAllowed: false,
    });

    await expect(router.complete(request)).rejects.toBeInstanceOf(AIProvidersExhaustedError);
  });

  it("opens provider circuits after repeated failures and skips them during cooldown", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => providerResponse("", 503));
    const router = new AIProviderRouter({
      configurations: providerConfigurations,
      paidProvidersAllowed: true,
      fetcher,
      wait: async () => {},
    });

    await expect(router.complete(request)).rejects.toBeInstanceOf(AIProvidersExhaustedError);
    await expect(router.complete(request)).rejects.toBeInstanceOf(AIProvidersExhaustedError);
    expect(router.status().every((provider) => provider.status === "cooldown")).toBe(true);

    const callCount = fetcher.mock.calls.length;
    await expect(router.complete(request)).rejects.toBeInstanceOf(AIProvidersExhaustedError);
    expect(fetcher).toHaveBeenCalledTimes(callCount);
  });
});
