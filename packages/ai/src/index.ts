import { z } from "zod";

export const PROVIDER_ORDER = ["nvidia", "groq", "openrouter", "freellm"] as const;
export type ProviderName = (typeof PROVIDER_ORDER)[number];

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type ChatTask = {
  taskType: string;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
};

export type ProviderConfig = {
  name: ProviderName;
  baseUrl: string;
  apiKey: string;
  model: string;
  isLocal: boolean;
};

export type AiRouterOptions = {
  providers: ProviderConfig[];
  allowPaidAi: boolean;
  timeoutMs?: number;
  maxRetriesPerProvider?: number;
  fetcher?: typeof fetch;
  now?: () => number;
  onUsage?: (record: AiUsageRecord) => Promise<void> | void;
};

export type AiUsageRecord = {
  requestedProvider: ProviderName | null;
  actualProvider: ProviderName;
  model: string;
  taskType: string;
  latencyMs: number;
  retryCount: number;
  fallbackLevel: number;
  error?: string;
};

export class AiProvidersUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiProvidersUnavailableError";
  }
}

const ChatCompletionSchema = z.object({
  choices: z.array(
    z.object({
      message: z.object({
        content: z.string(),
      }),
    }),
  ).min(1),
  usage: z.object({
    prompt_tokens: z.number().int().nonnegative().optional(),
    completion_tokens: z.number().int().nonnegative().optional(),
  }).optional(),
});

type ProviderFailure = {
  provider: ProviderName;
  status?: number;
  message: string;
  retryAfterMs?: number;
};

const defaultProviderIndex = new Map(PROVIDER_ORDER.map((name, index) => [name, index]));

export function configuredProvidersFromEnv(
  env: Record<string, string | undefined>,
): ProviderConfig[] {
  const candidates: ProviderConfig[] = [
    {
      name: "nvidia",
      baseUrl: "https://integrate.api.nvidia.com/v1",
      apiKey: env.NVIDIA_NIM_API_KEY ?? "",
      model: env.NVIDIA_NIM_MODEL ?? "",
      isLocal: false,
    },
    {
      name: "groq",
      baseUrl: "https://api.groq.com/openai/v1",
      apiKey: env.GROQ_API_KEY ?? "",
      model: env.GROQ_MODEL ?? "",
      isLocal: false,
    },
    {
      name: "openrouter",
      baseUrl: "https://openrouter.ai/api/v1",
      apiKey: env.OPENROUTER_API_KEY ?? "",
      model: env.OPENROUTER_MODEL ?? "",
      isLocal: false,
    },
    {
      name: "freellm",
      baseUrl: env.FREELLM_BASE_URL ?? "http://localhost:3000/v1",
      apiKey: env.FREELLM_API_KEY ?? "",
      model: env.FREELLM_FALLBACK_MODEL ?? "",
      isLocal: isLoopbackUrl(env.FREELLM_BASE_URL ?? "http://localhost:3000/v1"),
    },
  ];

  return candidates
    .filter((provider) => provider.apiKey.length > 0 && provider.model.length > 0)
    .sort((left, right) => (defaultProviderIndex.get(left.name) ?? 99) - (defaultProviderIndex.get(right.name) ?? 99));
}

export function isLoopbackUrl(value: string): boolean {
  try {
    const hostname = new URL(value).hostname.toLowerCase();
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname === "[::1]";
  } catch {
    return false;
  }
}

export function createAiRouter(options: AiRouterOptions) {
  const fetcher = options.fetcher ?? fetch;
  const now = options.now ?? Date.now;
  const cooldowns = new Map<ProviderName, number>();
  const timeoutMs = options.timeoutMs ?? 20_000;
  const maxRetries = Math.max(0, Math.min(1, options.maxRetriesPerProvider ?? 1));

  async function complete(task: ChatTask): Promise<{
    content: string;
    provider: ProviderName;
    model: string;
    usage?: { inputTokens?: number; outputTokens?: number };
  }> {
    const failures: ProviderFailure[] = [];
    const activeProviders = [...options.providers].sort(
      (left, right) =>
        (defaultProviderIndex.get(left.name) ?? 99) - (defaultProviderIndex.get(right.name) ?? 99),
    );

    for (const [fallbackLevel, provider] of activeProviders.entries()) {
      if (!options.allowPaidAi && !provider.isLocal) {
        failures.push({ provider: provider.name, message: "Paid AI access is disabled." });
        continue;
      }

      const cooldownUntil = cooldowns.get(provider.name) ?? 0;
      if (cooldownUntil > now()) {
        failures.push({
          provider: provider.name,
          message: "Provider is in cooldown after a rate limit.",
          retryAfterMs: cooldownUntil - now(),
        });
        continue;
      }

      let retryCount = 0;
      while (true) {
        const startedAt = now();
        try {
          const response = await fetcher(`${provider.baseUrl.replace(/\/+$/, "")}/chat/completions`, {
            method: "POST",
            headers: {
              "content-type": "application/json",
              authorization: `Bearer ${provider.apiKey}`,
            },
            body: JSON.stringify({
              model: provider.model,
              messages: task.messages,
              temperature: task.temperature ?? 0.2,
              max_tokens: task.maxTokens ?? 1200,
            }),
            signal: AbortSignal.timeout(timeoutMs),
          });

          if (!response.ok) {
            const retryAfterMs = parseRetryAfter(response.headers.get("retry-after"), now());
            const failure: ProviderFailure = {
              provider: provider.name,
              status: response.status,
              message: `Provider returned HTTP ${response.status}.`,
              retryAfterMs,
            };
            failures.push(failure);
            if (response.status === 429 && retryAfterMs !== undefined) {
              cooldowns.set(provider.name, now() + retryAfterMs);
            }
            if ((response.status >= 500 || response.status === 408) && retryCount < maxRetries) {
              retryCount += 1;
              continue;
            }
            await options.onUsage?.({
              requestedProvider: null,
              actualProvider: provider.name,
              model: provider.model,
              taskType: task.taskType,
              latencyMs: Math.max(0, now() - startedAt),
              retryCount,
              fallbackLevel,
              error: failure.message,
            });
            break;
          }

          const payload = ChatCompletionSchema.parse(await response.json());
          const usageRecord: AiUsageRecord = {
            requestedProvider: null,
            actualProvider: provider.name,
            model: provider.model,
            taskType: task.taskType,
            latencyMs: Math.max(0, now() - startedAt),
            retryCount,
            fallbackLevel,
          };
          await options.onUsage?.(usageRecord);
          return {
            content: payload.choices[0].message.content,
            provider: provider.name,
            model: provider.model,
            usage: payload.usage
              ? {
                  inputTokens: payload.usage.prompt_tokens,
                  outputTokens: payload.usage.completion_tokens,
                }
              : undefined,
          };
        } catch (error) {
          const message = error instanceof Error ? error.message : "Provider request failed.";
          failures.push({ provider: provider.name, message });
          await options.onUsage?.({
            requestedProvider: null,
            actualProvider: provider.name,
            model: provider.model,
            taskType: task.taskType,
            latencyMs: Math.max(0, now() - startedAt),
            retryCount,
            fallbackLevel,
            error: message,
          });
          break;
        }
      }
    }

    throw new AiProvidersUnavailableError(
      failures.length
        ? `No AI provider completed the request (${failures.map((failure) => `${failure.provider}: ${failure.message}`).join("; ")}).`
        : "No AI providers are configured.",
    );
  }

  return { complete };
}

function parseRetryAfter(value: string | null, currentTime: number): number | undefined {
  if (!value) {
    return undefined;
  }
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return seconds * 1000;
  }
  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? undefined : Math.max(0, timestamp - currentTime);
}
