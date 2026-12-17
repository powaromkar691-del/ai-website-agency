import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { getPrisma } from "@agency/database";
import { LoginSchema } from "@agency/shared";
import { env } from "./env.js";

const SESSION_COOKIE_NAME = env.SESSION_COOKIE_NAME;
const SESSION_TTL_HOURS = env.SESSION_TTL_HOURS;
const SAFE_USER_SELECT = {
  id: true,
  email: true,
  name: true,
  role: true,
  workspaceId: true,
} as const;

export type AuthenticatedUser = {
  id: string;
  email: string;
  name: string;
  role: "OWNER" | "ADMINISTRATOR" | "OPERATOR";
  workspaceId: string;
};

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function getAuthenticatedUser(request: FastifyRequest): Promise<AuthenticatedUser | null> {
  const token = request.cookies[SESSION_COOKIE_NAME];
  if (!token) {
    return null;
  }

  const prisma = getPrisma();
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { select: SAFE_USER_SELECT } },
  });

  if (!session) {
    return null;
  }
  if (session.expiresAt <= new Date()) {
    await prisma.session.delete({ where: { id: session.id } });
    return null;
  }
  return session.user;
}

export async function requireUser(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<AuthenticatedUser | null> {
  const user = await getAuthenticatedUser(request);
  if (!user) {
    await reply.code(401).send({ error: "Authentication required." });
    return null;
  }
  return user;
}

export async function registerAuthRoutes(app: FastifyInstance): Promise<void> {
  app.post(
    "/api/v1/auth/login",
    { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const parsed = LoginSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: "Invalid login details." });
      }

      const prisma = getPrisma();
      const user = await prisma.user.findUnique({
        where: { email: parsed.data.email },
        select: { ...SAFE_USER_SELECT, passwordHash: true },
      });
      const passwordMatches = user
        ? await bcrypt.compare(parsed.data.password, user.passwordHash)
        : await bcrypt.compare(parsed.data.password, "$2b$12$Vokf/KK96TqzdQjP0xs2fOkuQUvg7dQjy7pVx1gk3IrsXahCfhVCq");

      if (!user || !passwordMatches) {
        return reply.code(401).send({ error: "Email or password is incorrect." });
      }

      const token = randomBytes(32).toString("base64url");
      const expiresAt = new Date(Date.now() + SESSION_TTL_HOURS * 60 * 60 * 1000);
      await prisma.$transaction([
        prisma.session.create({
          data: { tokenHash: hashToken(token), userId: user.id, expiresAt },
        }),
        prisma.auditLog.create({
          data: {
            workspaceId: user.workspaceId,
            actorId: user.id,
            action: "AUTH_LOGIN",
            targetType: "User",
            targetId: user.id,
          },
        }),
      ]);

      return reply
        .setCookie(SESSION_COOKIE_NAME, token, {
          httpOnly: true,
          secure: env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/",
          expires: expiresAt,
        })
        .send({ user: withoutPassword(user) });
    },
  );

  app.get("/api/v1/auth/me", async (request, reply) => {
    const user = await getAuthenticatedUser(request);
    if (!user) {
      return reply.code(401).send({ error: "Authentication required." });
    }
    return { user };
  });

  app.post("/api/v1/auth/logout", async (request, reply) => {
    const token = request.cookies[SESSION_COOKIE_NAME];
    if (token) {
      const prisma = getPrisma();
      const session = await prisma.session.findUnique({
        where: { tokenHash: hashToken(token) },
        select: { id: true, user: { select: { id: true, workspaceId: true } } },
      });
      if (session) {
        await prisma.$transaction([
          prisma.session.delete({ where: { id: session.id } }),
          prisma.auditLog.create({
            data: {
              workspaceId: session.user.workspaceId,
              actorId: session.user.id,
              action: "AUTH_LOGOUT",
              targetType: "User",
              targetId: session.user.id,
            },
          }),
        ]);
      }
    }

    return reply
      .clearCookie(SESSION_COOKIE_NAME, { path: "/" })
      .code(204)
      .send();
  });
}

function withoutPassword<T extends { passwordHash: string }>(user: T) {
  const { passwordHash: _passwordHash, ...safeUser } = user;
  return safeUser;
}
