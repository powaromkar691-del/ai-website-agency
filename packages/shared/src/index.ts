import { z } from "zod";

export const UserRoleSchema = z.enum(["OWNER", "ADMINISTRATOR", "OPERATOR"]);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const LoginSchema = z.object({
  email: z.string().email().max(254).transform((value) => value.trim().toLowerCase()),
  password: z.string().min(1).max(256),
});
export type LoginInput = z.infer<typeof LoginSchema>;

export const DiscoveryQuerySchema = z.object({
  city: z.string().trim().min(2).max(120),
  countryCode: z.string().trim().length(2).transform((value) => value.toUpperCase()),
  category: z.string().trim().min(2).max(100),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type DiscoveryQuery = z.infer<typeof DiscoveryQuerySchema>;

export const WebsiteStatusSchema = z.enum([
  "WEBSITE_VERIFIED",
  "WEBSITE_LIKELY",
  "NO_WEBSITE_FOUND_IN_CHECKED_SOURCES",
  "WEBSITE_UNAVAILABLE",
  "WEBSITE_STATUS_UNCERTAIN",
]);
export type WebsiteStatus = z.infer<typeof WebsiteStatusSchema>;

export const ApiErrorSchema = z.object({
  error: z.string(),
  requestId: z.string().optional(),
});
