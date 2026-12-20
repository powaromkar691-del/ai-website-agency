import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import Fastify, { type FastifyInstance } from "fastify";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { authenticate, createSessionTokens, hashToken, setSessionCookies } from "./auth.js";
import {
  AIContentRefusedError,
  AIProviderRouter,
  AIProvidersExhaustedError,
  aiCompletionRequestSchema,
  providerOrder,
} from "./ai/provider-router.js";
import {
  discoverBusinesses,
  DiscoverySourceError,
  discoverySearchSchema,
} from "./discovery/overpass.js";
import { createDatabase, type AgencyDatabase } from "./database.js";
import { env } from "./env.js";
import { initialWorkspaceSettings } from "./workspace-defaults.js";
import { registerWorkspaceRoutes } from "./workspace-routes.js";

const emailSchema = z.string().trim().email().max(254).transform((email) => email.toLowerCase());
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(256),
});
export const registrationSchema = z.object({
  displayName: z.string().trim().min(2).max(80),
  workspaceName: z.string().trim().min(2).max(100),
  email: emailSchema,
  password: z.string().min(12).max(256),
});

type ServerOptions = { database?: AgencyDatabase | null };

export function createServer(options: ServerOptions = {}): FastifyInstance {
  const database = Object.hasOwn(options, "database")
    ? options.database ?? null
    : createDatabase(env.DATABASE_URL);
  const app = Fastify({
    logger: env.NODE_ENV !== "test",
    trustProxy: false,
    bodyLimit: 256 * 1024,
  });
  const aiRouter = new AIProviderRouter();

  app.decorateRequest("auth", null);
  app.register(cookie);
  app.register(cors, {
    origin: env.WEB_ORIGIN,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["content-type", "x-csrf-token"],
  });
  app.register(rateLimit, {
    global: true,
    max: 120,
    timeWindow: "1 minute",
  });

  app.addHook("onSend", async (_request, reply, payload) => {
    reply.header("x-content-type-options", "nosniff");
    reply.header("referrer-policy", "same-origin");
    reply.header("x-frame-options", "DENY");
    reply.header("cache-control", "no-store");
    return payload;
  });

  app.setErrorHandler((error, request, reply) => {
    const statusCode =
      typeof error === "object" &&
      error !== null &&
      "statusCode" in error &&
      typeof error.statusCode === "number"
        ? error.statusCode
        : undefined;
    request.log.error(
      { errorName: error instanceof Error ? error.name : "UnknownError", statusCode },
      "API request failed",
    );
    reply.code(500).send({ error: "INTERNAL_SERVER_ERROR" });
  });

  app.addHook("onClose", async () => {
    await database?.$disconnect();
  });

  app.get("/api/v1/health", async (_request, reply) => {
    if (!database) {
      return reply.send({ status: "ok", database: "unconfigured" });
    }

    try {
      await database.$queryRaw`SELECT 1`;
      return reply.send({ status: "ok", database: "connected" });
    } catch (error) {
      app.log.warn({ errorName: error instanceof Error ? error.name : "UnknownError" }, "Database health check failed");
      return reply.code(503).send({ status: "degraded", database: "unavailable" });
    }
  });

  app.post(
    "/api/v1/auth/register",
    { config: { rateLimit: { max: 5, timeWindow: "1 hour" } } },
    async (request, reply) => {
      const parsed = registrationSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: "INVALID_REGISTRATION_REQUEST" });
      }
      if (!database) return reply.code(503).send({ error: "DATABASE_UNAVAILABLE" });

      try {
        await database.$queryRaw`SELECT 1`;
      } catch (error) {
        request.log.warn(
          { errorName: error instanceof Error ? error.name : "UnknownError" },
          "Registration blocked because the database is unavailable",
        );
        return reply.code(503).send({ error: "DATABASE_UNAVAILABLE" });
      }

      const existingUser = await database.user.findUnique({ where: { email: parsed.data.email } });
      if (existingUser) return reply.code(409).send({ error: "EMAIL_ALREADY_REGISTERED" });

      const passwordHash = await bcrypt.hash(parsed.data.password, 12);
      const { sessionToken, csrfToken } = createSessionTokens();
      const expiresAt = new Date(Date.now() + env.SESSION_TTL_HOURS * 60 * 60 * 1000);
      let registration: Awaited<ReturnType<typeof createRegistration>>;

      try {
        registration = await createRegistration(database, {
          displayName: parsed.data.displayName,
          workspaceName: parsed.data.workspaceName,
          email: parsed.data.email,
          passwordHash,
          sessionToken,
          csrfToken,
          expiresAt,
        });
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          return reply.code(409).send({ error: "EMAIL_ALREADY_REGISTERED" });
        }
        throw error;
      }

      setSessionCookies(reply, sessionToken, csrfToken, registration.session.expiresAt);
      return reply.code(201).send({
        user: {
          id: registration.user.id,
          email: registration.user.email,
          displayName: registration.user.displayName,
          role: registration.user.role,
        },
        workspaceId: registration.workspaceId,
        workspaceName: registration.workspaceName,
        csrfToken,
        expiresAt: registration.session.expiresAt.toISOString(),
      });
    },
  );

  app.post(
    "/api/v1/auth/login",
    { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const parsed = loginSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: "INVALID_LOGIN_REQUEST" });
      }
      if (!database) return reply.code(503).send({ error: "DATABASE_UNAVAILABLE" });

      try {
        await database.$queryRaw`SELECT 1`;
      } catch (error) {
        request.log.warn(
          { errorName: error instanceof Error ? error.name : "UnknownError" },
          "Login blocked because the database is unavailable",
        );
        return reply.code(503).send({ error: "DATABASE_UNAVAILABLE" });
      }

      const user = await database.user.findUnique({
        where: { email: parsed.data.email },
        include: { workspace: { select: { name: true } } },
      });
      const passwordMatches = user
        ? await (await import("bcryptjs")).compare(parsed.data.password, user.passwordHash)
        : false;
      if (!user || !passwordMatches || user.disabledAt) {
        return reply.code(401).send({ error: "INVALID_CREDENTIALS" });
      }

      const { sessionToken, csrfToken } = createSessionTokens();
      const expiresAt = new Date(Date.now() + env.SESSION_TTL_HOURS * 60 * 60 * 1000);
      const session = await database.$transaction(async (transaction) => {
        const createdSession = await transaction.session.create({
          data: {
            userId: user.id,
            workspaceId: user.workspaceId,
            tokenHash: hashToken(sessionToken),
            csrfTokenHash: hashToken(csrfToken),
            expiresAt,
          },
        });
        await transaction.user.update({
          where: { id: user.id },
          data: { lastLoginAt: new Date() },
        });
        await transaction.auditLog.create({
          data: {
            workspaceId: user.workspaceId,
            userId: user.id,
            action: "auth.login",
          },
        });
        return createdSession;
      });

      setSessionCookies(reply, sessionToken, csrfToken, session.expiresAt);
      return reply.send({
        user: {
          id: user.id,
          email: user.email,
          displayName: user.displayName,
          role: user.role,
        },
        workspaceId: user.workspaceId,
        workspaceName: user.workspace.name,
        csrfToken,
        expiresAt: session.expiresAt.toISOString(),
      });
    },
  );

  app.get(
    "/api/v1/auth/me",
    { preHandler: async (request, reply) => authenticate(database, request, reply) },
    async (request) => ({
      user: {
        id: request.auth!.userId,
        email: request.auth!.email,
        displayName: request.auth!.displayName,
        role: request.auth!.role,
      },
      workspaceId: request.auth!.workspaceId,
      workspaceName: request.auth!.workspaceName,
    }),
  );

  app.post(
    "/api/v1/auth/logout",
    { preHandler: async (request, reply) => authenticate(database, request, reply) },
    async (request, reply) => {
      await database!.session.delete({ where: { id: request.auth!.sessionId } });
      reply.clearCookie("agency_session", { path: "/" });
      reply.clearCookie("agency_csrf", { path: "/" });
      return reply.code(204).send();
    },
  );

  app.get(
    "/api/v1/dashboard",
    { preHandler: async (request, reply) => authenticate(database, request, reply) },
    async (request, reply) => {
      const workspaceId = request.auth!.workspaceId;
      const db = database!;
      const [
        businessesDiscovered,
        websitesChecked,
        noWebsiteFound,
        researchReports,
        qualifiedLeads,
        outreachEligible,
        activeProjects,
        websitesDelivered,
        customers,
      ] = await Promise.all([
        db.business.count({ where: { workspaceId } }),
        db.websiteVerification.count({ where: { business: { is: { workspaceId } } } }),
        db.business.count({ where: { workspaceId, websiteStatus: "NO_WEBSITE_FOUND_IN_CHECKED_SOURCES" } }),
        db.researchReport.count({ where: { workspaceId } }),
        db.lead.count({ where: { workspaceId, status: "QUALIFIED" } }),
        db.outreachEligibility.count({ where: { workspaceId, status: "ELIGIBLE" } }),
        db.websiteProject.count({
          where: {
            workspaceId,
            status: { notIn: ["DELIVERED", "FAILED", "ARCHIVED"] },
          },
        }),
        db.deployment.count({ where: { workspaceId, status: "VERIFIED", verifiedAt: { not: null } } }),
        db.customer.count({ where: { workspaceId } }),
      ]);

      return reply.send({
        metrics: {
          businessesDiscovered,
          websitesChecked,
          noWebsiteFound,
          researchReports,
          qualifiedLeads,
          outreachEligible,
          activeProjects,
          websitesDelivered,
          conversionRate: qualifiedLeads === 0 ? 0 : (customers / qualifiedLeads) * 100,
        },
      });
    },
  );

  app.get(
    "/api/v1/providers",
    { preHandler: async (request, reply) => authenticate(database, request, reply) },
    async () => ({
      priority: providerOrder,
      paidAIAllowed: env.ALLOW_PAID_AI === "true",
      providers: aiRouter.status(),
    }),
  );

  app.post(
    "/api/v1/ai/complete",
    { preHandler: async (request, reply) => authenticate(database, request, reply) },
    async (request, reply) => {
      const parsed = aiCompletionRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: "INVALID_AI_REQUEST" });
      }

      try {
        const completion = await aiRouter.complete(parsed.data);
        await database!.aIUsage.createMany({
          data: completion.attempts.map((attempt) => ({
            workspaceId: request.auth!.workspaceId,
            requestedProvider: completion.requestedProvider,
            actualProvider: attempt.provider,
            model: attempt.model,
            taskType: completion.taskType,
            workflowId: completion.workflowId,
            latencyMs: attempt.latencyMs,
            inputTokens: attempt.provider === completion.actualProvider
              ? completion.inputTokens
              : undefined,
            outputTokens: attempt.provider === completion.actualProvider
              ? completion.outputTokens
              : undefined,
            retryCount: attempt.retryCount,
            fallbackLevel: attempt.fallbackLevel,
            error: attempt.error,
          })),
        });
        return reply.send({
          text: completion.text,
          requestedProvider: completion.requestedProvider,
          actualProvider: completion.actualProvider,
          model: completion.model,
          taskType: completion.taskType,
          workflowId: completion.workflowId,
          latencyMs: completion.latencyMs,
          inputTokens: completion.inputTokens,
          outputTokens: completion.outputTokens,
          retryCount: completion.retryCount,
          fallbackLevel: completion.fallbackLevel,
        });
      } catch (error) {
        if (error instanceof AIContentRefusedError) {
          return reply.code(422).send({ error: "AI_PROVIDER_REFUSED_REQUEST" });
        }
        if (error instanceof AIProvidersExhaustedError) {
          await database!.aIUsage.createMany({
            data: error.attempts.map((attempt) => ({
              workspaceId: request.auth!.workspaceId,
              requestedProvider: parsed.data.requestedProvider,
              actualProvider: attempt.provider,
              model: attempt.model,
              taskType: parsed.data.taskType,
              workflowId: parsed.data.workflowId,
              latencyMs: attempt.latencyMs,
              retryCount: attempt.retryCount,
              fallbackLevel: attempt.fallbackLevel,
              error: attempt.error ?? "provider_unavailable",
            })),
          });
          return reply.code(503).send({
            error: "AI_PROVIDERS_UNAVAILABLE",
            attempted: error.attempts.map(({ provider, error: reason }) => ({ provider, reason })),
          });
        }
        throw error;
      }
    },
  );

  app.post(
    "/api/v1/discovery/search",
    {
      config: { rateLimit: { max: 1, timeWindow: "10 seconds" } },
      preHandler: async (request, reply) => authenticate(database, request, reply),
    },
    async (request, reply) => {
      const parsed = discoverySearchSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: "INVALID_DISCOVERY_REQUEST" });
      }
      if (!database) return reply.code(503).send({ error: "DATABASE_UNAVAILABLE" });

      try {
        return reply.send(
          await discoverBusinesses(database, request.auth!.workspaceId, parsed.data),
        );
      } catch (error) {
        if (error instanceof DiscoverySourceError) {
          if (error.retryAfterSeconds !== undefined) {
            reply.header("retry-after", String(error.retryAfterSeconds));
          }
          return reply.code(error.httpStatus).send({ error: error.code });
        }
        throw error;
      }
    },
  );

  registerWorkspaceRoutes(app, database, aiRouter);
  return app;
}

async function createRegistration(
  database: AgencyDatabase,
  input: {
    displayName: string;
    workspaceName: string;
    email: string;
    passwordHash: string;
    sessionToken: string;
    csrfToken: string;
    expiresAt: Date;
  },
) {
  return database.$transaction(async (transaction) => {
    const workspace = await transaction.workspace.create({
      data: {
        name: input.workspaceName,
        users: {
          create: {
            email: input.email,
            displayName: input.displayName,
            passwordHash: input.passwordHash,
            role: "OWNER",
          },
        },
        systemSettings: { create: initialWorkspaceSettings },
      },
      include: { users: true },
    });
    const user = workspace.users[0];
    if (!user) throw new Error("Workspace registration did not create its owner.");

    const session = await transaction.session.create({
      data: {
        userId: user.id,
        workspaceId: workspace.id,
        tokenHash: hashToken(input.sessionToken),
        csrfTokenHash: hashToken(input.csrfToken),
        expiresAt: input.expiresAt,
      },
    });
    await transaction.auditLog.create({
      data: {
        workspaceId: workspace.id,
        userId: user.id,
        action: "auth.register",
      },
    });

    return { workspaceId: workspace.id, workspaceName: workspace.name, user, session };
  });
}

function isUniqueConstraintError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}
