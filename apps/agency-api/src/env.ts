import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  API_HOST: z.string().min(1).default("127.0.0.1"),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  WEB_ORIGIN: z.url().default("http://localhost:3001"),
  DATABASE_URL: z.string().min(1).optional(),
  NOMINATIM_API_URL: z.url().default("https://nominatim.openstreetmap.org/search"),
  OVERPASS_API_URL: z.url().default("https://maps.vk.com/osm/tools/overpass/api/interpreter"),
  OVERPASS_FALLBACK_API_URL: z.url().default("https://overpass.private.coffee/api/interpreter"),
  SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(720).default(12),
  ALLOW_PAID_AI: z.enum(["true", "false"]).default("false"),
  ALLOW_PAID_SERVICES: z.enum(["true", "false"]).default("false"),
  MAX_MONTHLY_SPEND: z.coerce.number().nonnegative().default(0),
  NVIDIA_NIM_API_KEY: z.string().optional(),
  NVIDIA_NIM_MODEL: z.string().optional(),
  GROQ_API_KEY: z.string().optional(),
  GROQ_MODEL: z.string().optional(),
  OPENROUTER_API_KEY: z.string().optional(),
  OPENROUTER_MODEL: z.string().optional(),
  FREELLM_BASE_URL: z.url().default("http://127.0.0.1:31415/v1"),
  FREELLM_API_KEY: z.string().optional(),
  FREELLM_FALLBACK_MODEL: z.string().optional(),
});

export const env = envSchema.parse(process.env);
