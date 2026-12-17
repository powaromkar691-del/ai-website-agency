import { configuredProvidersFromEnv, createAiRouter } from "@agency/ai";
import { getPrisma } from "@agency/database";
import type { ChatTask } from "@agency/ai";
import { env } from "./env.js";

const router = createAiRouter({
  providers: configuredProvidersFromEnv(process.env),
  allowPaidAi: env.ALLOW_PAID_AI,
  timeoutMs: env.AI_REQUEST_TIMEOUT_MS,
  maxRetriesPerProvider: env.AI_MAX_RETRIES_PER_PROVIDER,
  onUsage: async (record) => {
    await getPrisma().aIUsage.create({
      data: {
        requestedProvider: record.requestedProvider,
        actualProvider: record.actualProvider,
        model: record.model,
        taskType: record.taskType,
        latencyMs: record.latencyMs,
        retryCount: record.retryCount,
        fallbackLevel: record.fallbackLevel,
        error: record.error,
      },
    });
  },
});

export function completeAiTask(task: ChatTask) {
  return router.complete(task);
}