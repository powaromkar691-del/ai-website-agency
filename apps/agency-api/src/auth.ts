import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { env } from "./env.js";
import type { AgencyDatabase } from "./database.js";

export type AuthContext = {
  sessionId: string;
  userId: string;
  workspaceId: string;
  workspaceName: string;
  role: "OWNER" | "ADMINISTRATOR" | "OPERATOR";
  email: string;
  displayName: string | null;
  csrfTokenHash: string;
};

declare module "fastify" {
  interface FastifyRequest {
    auth: AuthContext | null;
  }
}

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function authenticate(
  database: AgencyDatabase | null,
  request: FastifyRequest,
  reply: FastifyReply,
) {
  if (!database) {
    return reply.code(503).send({ error: "DATABASE_UNAVAILABLE" });
  }

  try {
    await database.$queryRaw`SELECT 1`;
  } catch (error) {
    request.log.warn(
      { errorName: error instanceof Error ? error.name : "UnknownError" },
      "Authentication blocked because the database is unavailable",
    );
    return reply.code(503).send({ error: "DATABASE_UNAVAILABLE" });
  }

  const token = request.cookies.agency_session;
  if (!token) return reply.code(401).send({ error: "AUTHENTICATION_REQUIRED" });

  const session = await database.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true, workspace: true },
  });

  if (!session || session.expiresAt <= new Date() || session.user.disabledAt) {
    if (session) await database.session.delete({ where: { id: session.id } });
    reply.clearCookie("agency_session", { path: "/" });
    reply.clearCookie("agency_csrf", { path: "/" });
    return reply.code(401).send({ error: "SESSION_INVALID_OR_EXPIRED" });
  }

  if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
    const origin = request.headers.origin;
    const csrfHeader = request.headers["x-csrf-token"];
    const csrfCookie = request.cookies.agency_csrf;
    if (
      origin !== env.WEB_ORIGIN ||
      typeof csrfHeader !== "string" ||
      !csrfCookie ||
      !safeHashEquals(hashToken(csrfHeader), hashToken(csrfCookie)) ||
      !safeHashEquals(hashToken(csrfHeader), session.csrfTokenHash)
    ) {
      return reply.code(403).send({ error: "CSRF_VALIDATION_FAILED" });
    }
  }

  request.auth = {
    sessionId: session.id,
    userId: session.user.id,
    workspaceId: session.workspaceId,
    workspaceName: session.workspace.name,
    role: session.user.role,
    email: session.user.email,
    displayName: session.user.displayName,
    csrfTokenHash: session.csrfTokenHash,
  };
}

export function createSessionTokens() {
  return {
    sessionToken: randomBytes(32).toString("base64url"),
    csrfToken: randomBytes(32).toString("base64url"),
  };
}

export function setSessionCookies(
  reply: FastifyReply,
  sessionToken: string,
  csrfToken: string,
  expiresAt: Date,
) {
  const cookieOptions = {
    path: "/",
    sameSite: "strict" as const,
    secure: env.NODE_ENV === "production",
    expires: expiresAt,
  };
  reply.setCookie("agency_session", sessionToken, {
    ...cookieOptions,
    httpOnly: true,
  });
  reply.setCookie("agency_csrf", csrfToken, {
    ...cookieOptions,
    httpOnly: false,
  });
}

function safeHashEquals(left: string, right: string) {
  const leftBuffer = Buffer.from(left, "hex");
  const rightBuffer = Buffer.from(right, "hex");
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}
