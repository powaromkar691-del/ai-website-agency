import "dotenv/config";
import { z } from "zod";

const EnvironmentSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  API_HOST: z.string().min(1).default("127.0.0.1"),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  WEB_ORIGIN: z.string().url().default("http://localhost:3001"),
  DATABASE_URL: z.string().optional(),
  SESSION_COOKIE_NAME: z.string().min(1).default("agency_session"),
  SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(24),
  NVIDIA_NIM_API_KEY: z.string().optional(),
  NVIDIA_NIM_MODEL: z.string().optional(),
  GROQ_API_KEY: z.string().optional(),
  GROQ_MODEL: z.string().optional(),
  OPENROUTER_API_KEY: z.string().optional(),
  OPENROUTER_MODEL: z.string().optional(),
  FREELLM_BASE_URL: z.string().url().default("http://localhost:3000/v1"),
  FREELLM_API_KEY: z.string().optional(),
  FREELLM_FALLBACK_MODEL: z.string().optional(),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(20000),
  AI_MAX_RETRIES_PER_PROVIDER: z.coerce.number().int().min(0).max(1).default(1),
  ALLOW_PAID_AI: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
  ALLOW_PAID_SERVICES: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
  MAX_MONTHLY_SPEND: z.coerce.number().min(0).default(0),
  OUTBOUND_ENABLED: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
  OUTBOUND_DAILY_LIMIT: z.coerce.number().int().min(0).default(0),
});

export const env = EnvironmentSchema.parse(process.env);