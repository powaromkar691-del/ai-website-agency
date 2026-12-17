import { describe, expect, it, vi } from "vitest";
import {
  AiProvidersUnavailableError,
  configuredProvidersFromEnv,
  createAiRouter,
  type ProviderConfig,
} from "./index.js";

const config = (name: ProviderConfig["name"]): ProviderConfig => ({
  name,
  baseUrl: name === "freellm" ? "http://localhost:3000/v1" : `https://${name}.example/v1`,
  apiKey: `${name}-test-key`,
  model: `${name}-test-model`,
  isLocal: name === "freellm",
});

const successfulResponse = (content: string) =>
  new Response(
    JSON.stringify({
      choices: [{ message: { content } }],
      usage: { prompt_tokens: 3, completion_tokens: 2 },
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );

describe("AI provider routing", () => {
  it("uses the configured providers in the fixed order and falls through on an unavailable provider", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("", { status: 503 }))
      .mockResolvedValueOnce(successfulResponse("from Groq"));

    const router = createAiRouter({
      providers: [config("openrouter"), config("groq"), config("nvidia")],
      allowPaidAi: true,
      fetcher,
      maxRetriesPerProvider: 0,
    });

    await expect(router.complete({ taskType: "research", messages: [{ role: "user", content: "test" }] }))
      .resolves.toMatchObject({ provider: "groq", content: "from Groq" });
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      "https://nvidia.example/v1/chat/completions",
      "https://groq.example/v1/chat/completions",
    ]);
  });

  it("does not call remote paid providers while paid AI is disabled", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const router = createAiRouter({
      providers: [config("nvidia"), config("groq")],
      allowPaidAi: false,
      fetcher,
    });

    await expect(router.complete({ taskType: "research", messages: [] }))
      .rejects.toBeInstanceOf(AiProvidersUnavailableError);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("uses FreeLLM only after the configured upstream providers fail", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("", { status: 503 }))
      .mockResolvedValueOnce(successfulResponse("fallback"));
    const router = createAiRouter({
      providers: [config("nvidia"), config("freellm")],
      allowPaidAi: true,
      fetcher,
      maxRetriesPerProvider: 0,
    });

    await expect(router.complete({ taskType: "research", messages: [] }))
      .resolves.toMatchObject({ provider: "freellm" });
    expect(fetcher.mock.calls[0][0]).toContain("nvidia.example");
    expect(fetcher.mock.calls[1][0]).toContain("localhost:3000");
  });

  it("skips a rate-limited provider during its Retry-After cooldown", async () => {
    let currentTime = 1000;
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("", { status: 429, headers: { "retry-after": "60" } }))
      .mockResolvedValueOnce(successfulResponse("groq"))
      .mockResolvedValueOnce(successfulResponse("groq again"));
    const router = createAiRouter({
      providers: [config("nvidia"), config("groq")],
      allowPaidAi: true,
      fetcher,
      now: () => currentTime,
    });

    await router.complete({ taskType: "research", messages: [] });
    currentTime += 1;
    await router.complete({ taskType: "research", messages: [] });

    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(fetcher.mock.calls[2][0]).toContain("groq.example");
  });

  it("loads providers in the specified order and excludes incomplete credentials", () => {
    expect(
      configuredProvidersFromEnv({
        GROQ_API_KEY: "configured",
        GROQ_MODEL: "model",
        NVIDIA_NIM_API_KEY: "configured",
        NVIDIA_NIM_MODEL: "model",
        FREELLM_BASE_URL: "http://localhost:3000/v1",
      }).map(({ name }) => name),
    ).toEqual(["nvidia", "groq"]);
  });
});
