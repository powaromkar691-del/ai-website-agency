import Fastify from "fastify";
import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import { configuredProvidersFromEnv } from "@agency/ai";
import { DatabaseUnavailableError, getPrisma } from "@agency/database";
import { requireUser, registerAuthRoutes } from "./auth.js";
import { registerDiscoveryRoutes } from "./discovery.js";
import { env } from "./env.js";

export function createServer() {
  const app = Fastify({
    logger: env.NODE_ENV === "test" ? false : {
      level: env.NODE_ENV === "production" ? "info" : "debug",
      redact: ["req.headers.authorization", "req.headers.cookie", "res.headers['set-cookie']"],
    },
    bodyLimit: 1024 * 1024,
  });

  app.register(cookie);
  app.register(cors, { origin: env.WEB_ORIGIN, credentials: true });
  app.register(rateLimit, { max: 100, timeWindow: "1 minute" });

  app.addHook("onRequest", async (request, reply) => {
    if (!["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) {
      return;
    }
    if (request.headers.origin !== env.WEB_ORIGIN) {
      await reply.code(403).send({ error: "Request origin is not allowed." });
    }
  });

  app.setErrorHandler((error, request, reply) => {
    request.log.error({ err: error }, "Request failed");
    if (error instanceof DatabaseUnavailableError) {
      return reply.code(503).send({ error: "Database unavailable. Configure DATABASE_URL.", requestId: request.id });
    }
    const errorStatus =
      error instanceof Error && "statusCode" in error && typeof error.statusCode === "number"
        ? error.statusCode
        : undefined;
    const statusCode = errorStatus && errorStatus >= 400 ? errorStatus : 500;
    return reply.code(statusCode).send({
      error: statusCode >= 500 ? "The request could not be completed." : error instanceof Error ? error.message : "Request failed.",
      requestId: request.id,
    });
  });

  app.get("/api/v1/health", async (_request, reply) => {
    let database: "available" | "unavailable" = "available";
    try {
      await getPrisma().$queryRaw`SELECT 1`;
    } catch {
      database = "unavailable";
    }
    const status = database === "available" ? "ok" : "degraded";
    return reply.code(database === "available" ? 200 : 503).send({
      status,
      dependencies: { database },
      paidAiEnabled: env.ALLOW_PAID_AI,
      paidServicesEnabled: env.ALLOW_PAID_SERVICES,
      outboundEnabled: env.OUTBOUND_ENABLED,
    });
  });

  app.register(async (routes) => {
    await registerAuthRoutes(routes);
    await registerDiscoveryRoutes(routes);

    routes.get("/api/v1/providers", async (request, reply) => {
      const user = await requireUser(request, reply);
      if (!user) return;
      const configured = configuredProvidersFromEnv(process.env);
      return {
        providers: ["nvidia", "groq", "openrouter", "freellm"].map((name) => {
          const provider = configured.find((item) => item.name === name);
          return {
            name,
            configured: Boolean(provider),
            model: provider?.model ?? null,
            status: provider ? "not_tested" : "unconfigured",
            enabled: Boolean(provider && (provider.isLocal || env.ALLOW_PAID_AI)),
          };
        }),
        paidAiEnabled: env.ALLOW_PAID_AI,
      };
    });

    routes.get("/api/v1/dashboard/summary", async (request, reply) => {
      const user = await requireUser(request, reply);
      if (!user) return;
      const prisma = getPrisma();

      const [businesses, websiteOpportunities, researchReports, qualifiedLeads, eligibleContacts, activeProjects, deliveredProjects] =
        await Promise.all([
          prisma.business.count({ where: { workspaceId: user.workspaceId } }),
          prisma.business.count({
            where: {
              workspaceId: user.workspaceId,
              websiteStatus: "NO_WEBSITE_FOUND_IN_CHECKED_SOURCES",
            },
          }),
          prisma.researchReport.count({ where: { business: { workspaceId: user.workspaceId } } }),
          prisma.lead.count({
            where: { business: { workspaceId: user.workspaceId }, status: "QUALIFIED" },
          }),
          prisma.outreachEligibility.count({
            where: { workspaceId: user.workspaceId, eligible: true },
          }),
          prisma.websiteProject.count({
            where: { workspaceId: user.workspaceId, status: { notIn: ["DELIVERED", "CANCELLED"] } },
          }),
          prisma.deployment.count({
            where: { project: { workspaceId: user.workspaceId }, status: "VERIFIED" },
          }),
        ]);

      return {
        generatedAt: new Date().toISOString(),
        metrics: {
          businesses,
          websiteOpportunities,
          researchReports,
          qualifiedLeads,
          eligibleContacts,
          activeProjects,
          deliveredProjects,
        },
      };
    });
  });

  return app;
}
