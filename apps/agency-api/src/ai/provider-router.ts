import { z } from "zod";
import { env } from "../env.js";

export const providerOrder = ["freellm", "openrouter", "nvidia", "groq"] as const;
export type ProviderName = (typeof providerOrder)[number];

export const aiCompletionRequestSchema = z.object({
  taskType: z.enum([
    "discovery",
    "research",
    "qualification",
    "requirements",
    "website_blueprint",
    "website_content",
  ]),
  requestedProvider: z.enum(providerOrder).optional(),
  workflowId: z.string().max(120).optional(),
  messages: z.array(
    z.object({
      role: z.enum(["system", "user", "assistant"]),
      content: z.string().min(1).max(20_000),
    }),
  ).min(1).max(40),
});

const responseSchema = z.object({
  model: z.string().optional(),
  choices: z.array(z.object({
    finish_reason: z.string().nullable().optional(),
    message: z.object({
      content: z.string().nullable().optional(),
      refusal: z.string().nullable().optional(),
    }),
  })).min(1),
  usage: z.object({
    prompt_tokens: z.number().int().nonnegative().optional(),
    completion_tokens: z.number().int().nonnegative().optional(),
  }).optional(),
});

export type ProviderConfiguration = {
  name: ProviderName;
  baseUrl: string;
  apiKey?: string;
  model?: string;
  local: boolean;
};

type Attempt = {
  provider: ProviderName;
  model: string;
  latencyMs: number;
  retryCount: number;
  fallbackLevel: number;
  error?: string;
};

type RouterDependencies = {
  configurations?: ProviderConfiguration[];
  paidProvidersAllowed?: boolean;
  fetcher?: typeof fetch;
  wait?: (milliseconds: number) => Promise<void>;
  now?: () => number;
};

export class AIProvidersExhaustedError extends Error {
  constructor(readonly attempts: Attempt[]) {
    super("All configured AI providers are unavailable.");
    this.name = "AIProvidersExhaustedError";
  }
}

export class AIContentRefusedError extends Error {
  constructor(readonly provider: ProviderName) {
    super("The AI provider refused this request.");
    this.name = "AIContentRefusedError";
  }
}

export type AICompletionInput = z.infer<typeof aiCompletionRequestSchema>;
export type AICompletion = {
  text: string;
  requestedProvider: ProviderName | null;
  actualProvider: ProviderName;
  model: string;
  taskType: AICompletionInput["taskType"];
  workflowId?: string;
  latencyMs: number;
  inputTokens?: number;
  outputTokens?: number;
  retryCount: number;
  fallbackLevel: number;
  attempts: Attempt[];
};

type ProviderState = {
  failures: number;
  cooldownUntil: number;
  lastError?: string;
  lastSuccessAt?: string;
};

const definitions: Record<ProviderName, Omit<ProviderConfiguration, "apiKey" | "model"> & {
  apiKey: string | undefined;
  model: string | undefined;
}> = {
  nvidia: {
    name: "nvidia",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    apiKey: env.NVIDIA_NIM_API_KEY,
    model: env.NVIDIA_NIM_MODEL,
    local: false,
  },
  groq: {
    name: "groq",
    baseUrl: "https://api.groq.com/openai/v1",
    apiKey: env.GROQ_API_KEY,
    model: env.GROQ_MODEL,
    local: false,
  },
  openrouter: {
    name: "openrouter",
    baseUrl: "https://openrouter.ai/api/v1",
    apiKey: env.OPENROUTER_API_KEY,
    model: env.OPENROUTER_MODEL,
    local: false,
  },
  freellm: {
    name: "freellm",
    baseUrl: env.FREELLM_BASE_URL,
    apiKey: env.FREELLM_API_KEY,
    model: env.FREELLM_FALLBACK_MODEL,
    local: true,
  },
};

const waitFor = (milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

export class AIProviderRouter {
  private readonly configurations: ProviderConfiguration[];
  private readonly states = new Map<ProviderName, ProviderState>();
  private readonly paidProvidersAllowed: boolean;
  private readonly fetcher: typeof fetch;
  private readonly wait: (milliseconds: number) => Promise<void>;
  private readonly now: () => number;

  constructor(dependencies: RouterDependencies = {}) {
    this.configurations = dependencies.configurations ?? providerOrder.map((name) => definitions[name]);
    this.paidProvidersAllowed =
      dependencies.paidProvidersAllowed ??
      (env.ALLOW_PAID_AI === "true" && env.MAX_MONTHLY_SPEND > 0);
    this.fetcher = dependencies.fetcher ?? fetch;
    this.wait = dependencies.wait ?? waitFor;
    this.now = dependencies.now ?? Date.now;
    for (const provider of providerOrder) {
      this.states.set(provider, { failures: 0, cooldownUntil: 0 });
    }
  }

  status() {
    return providerOrder.map((name, priority) => {
      const config = this.configurations.find((entry) => entry.name === name)!;
      const state = this.states.get(name)!;
      const configured = Boolean(config.baseUrl && config.model && config.apiKey);
      const blockedByPolicy = !config.local && !this.paidProvidersAllowed;
      return {
        provider: name,
        priority: priority + 1,
        configured,
        model: configured ? config.model : null,
        status: blockedByPolicy
          ? "disabled_by_cost_policy"
          : !configured
            ? "not_configured"
            : state.cooldownUntil > this.now()
              ? "cooldown"
              : "unknown",
        lastSuccessAt: state.lastSuccessAt ?? null,
        failures: state.failures,
        cooldownUntil: state.cooldownUntil > this.now()
          ? new Date(state.cooldownUntil).toISOString()
          : null,
      };
    });
  }

  async complete(rawInput: unknown): Promise<AICompletion> {
    const input = aiCompletionRequestSchema.parse(rawInput);
    const attempts: Attempt[] = [];
    const routingOrder = input.requestedProvider
      ? [input.requestedProvider, ...providerOrder.filter((name) => name !== input.requestedProvider)]
      : providerOrder;

    for (const [fallbackLevel, providerName] of routingOrder.entries()) {
      const config = this.configurations.find((entry) => entry.name === providerName);
      if (!config || (!config.local && !this.paidProvidersAllowed)) continue;
      if (!config.apiKey || !config.model) {
        attempts.push({
          provider: providerName,
          model: config.model ?? "unconfigured",
          latencyMs: 0,
          retryCount: 0,
          fallbackLevel,
          error: "not_configured",
        });
        continue;
      }

      const state = this.states.get(providerName)!;
      if (state.cooldownUntil > this.now()) {
        attempts.push({
          provider: providerName,
          model: config.model,
          latencyMs: 0,
          retryCount: 0,
          fallbackLevel,
          error: "circuit_open",
        });
        continue;
      }

      const attemptResult = await this.requestProvider(config, input, fallbackLevel);
      attempts.push(...attemptResult.attempts);
      if (attemptResult.completion) {
        state.failures = 0;
        state.cooldownUntil = 0;
        state.lastError = undefined;
        state.lastSuccessAt = new Date(this.now()).toISOString();
        return {
          ...attemptResult.completion,
          requestedProvider: input.requestedProvider ?? null,
          taskType: input.taskType,
          workflowId: input.workflowId,
          attempts,
        };
      }

      state.failures += 1;
      state.lastError = attemptResult.attempts.at(-1)?.error;
      if (state.failures >= 2) state.cooldownUntil = this.now() + 60_000;
    }

    throw new AIProvidersExhaustedError(attempts);
  }

  private async requestProvider(
    config: ProviderConfiguration,
    input: AICompletionInput,
    fallbackLevel: number,
  ): Promise<{ completion?: Omit<AICompletion, "requestedProvider" | "taskType" | "workflowId" | "attempts">; attempts: Attempt[] }> {
    const attempts: Attempt[] = [];
    for (let retryCount = 0; retryCount <= 1; retryCount += 1) {
      const startedAt = this.now();
      let response: Response;
      try {
        const baseUrl = config.baseUrl.replace(/\/+$/, "");
        response = await this.fetcher(new URL(`${baseUrl}/chat/completions`), {
          method: "POST",
          headers: {
            authorization: `Bearer ${config.apiKey}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            model: config.model,
            messages: input.messages,
          }),
          signal: AbortSignal.timeout(20_000),
        });
      } catch (error) {
        attempts.push({
          provider: config.name,
          model: config.model!,
          latencyMs: Math.max(0, this.now() - startedAt),
          retryCount,
          fallbackLevel,
          error: error instanceof Error ? error.name : "request_failed",
        });
        if (retryCount === 0) {
          await this.wait(250);
          continue;
        }
        break;
      }

      if (!response.ok) {
        const retryable = response.status === 429 || response.status >= 500;
        attempts.push({
          provider: config.name,
          model: config.model!,
          latencyMs: Math.max(0, this.now() - startedAt),
          retryCount,
          fallbackLevel,
          error: `http_${response.status}`,
        });
        if (retryable && retryCount === 0) {
          const retryAfter = parseRetryAfter(response.headers.get("retry-after"), this.now());
          if (retryAfter !== null && retryAfter > 5_000) break;
          await this.wait(retryAfter ?? 250);
          continue;
        }
        break;
      }

      const parsed = responseSchema.safeParse(await response.json().catch(() => undefined));
      if (!parsed.success) {
        attempts.push({
          provider: config.name,
          model: config.model!,
          latencyMs: Math.max(0, this.now() - startedAt),
          retryCount,
          fallbackLevel,
          error: "invalid_provider_response",
        });
        break;
      }

      const choice = parsed.data.choices[0];
      if (choice.finish_reason === "content_filter" || choice.message.refusal?.trim()) {
        throw new AIContentRefusedError(config.name);
      }

      const text = choice.message.content;
      if (!text) {
        attempts.push({
          provider: config.name,
          model: parsed.data.model ?? config.model!,
          latencyMs: Math.max(0, this.now() - startedAt),
          retryCount,
          fallbackLevel,
          error: "empty_provider_response",
        });
        break;
      }

      const latencyMs = Math.max(0, this.now() - startedAt);
      attempts.push({
        provider: config.name,
        model: parsed.data.model ?? config.model!,
        latencyMs,
        retryCount,
        fallbackLevel,
      });
      return {
        completion: {
          text,
          actualProvider: config.name,
          model: parsed.data.model ?? config.model!,
          latencyMs,
          inputTokens: parsed.data.usage?.prompt_tokens,
          outputTokens: parsed.data.usage?.completion_tokens,
          retryCount,
          fallbackLevel,
        },
        attempts,
      };
    }

    return { attempts };
  }
}

function parseRetryAfter(header: string | null, now: number): number | null {
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const timestamp = Date.parse(header);
  if (Number.isNaN(timestamp)) return null;
  return Math.max(0, timestamp - now);
}
