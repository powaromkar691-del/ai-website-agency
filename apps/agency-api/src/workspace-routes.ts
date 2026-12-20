import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate } from "./auth.js";
import { AIContentRefusedError, AIProvidersExhaustedError, type AIProviderRouter } from "./ai/provider-router.js";
import type { AgencyDatabase } from "./database.js";

const leadStatuses = ["NEW", "RESEARCHING", "QUALIFIED", "CONTACTED", "CUSTOMER", "DISQUALIFIED"] as const;
const leadStatusSchema = z.enum(leadStatuses);
const limitSchema = z.coerce.number().int().min(1).max(100).default(50);

const researchBriefSchema = z.object({
  businessId: z.string().min(1).max(120),
  focus: z.string().trim().min(8).max(1200),
});

const outreachCheckSchema = z.object({
  leadId: z.string().min(1).max(120),
  jurisdiction: z.string().trim().min(2).max(120),
  contactSource: z.string().trim().max(300).optional(),
  lawfulBasis: z.string().trim().max(300).optional(),
});

const customerSchema = z.object({ businessId: z.string().min(1).max(120) });
const projectSchema = z.object({
  customerId: z.string().min(1).max(120),
  name: z.string().trim().min(2).max(160),
});
const blueprintSchema = z.object({
  projectId: z.string().min(1).max(120),
  brief: z.string().trim().min(20).max(5000),
});
const automationSchema = z.object({
  workflow: z.enum(["lead-research", "website-qa"]),
  targetId: z.string().trim().max(120).optional(),
});
const settingSchema = z.object({
  key: z.enum(["workspace.timezone", "workflow.manualApproval", "notifications.digestEnabled"]),
  value: z.union([z.string().trim().min(1).max(80), z.boolean()]),
}).superRefine(({ key, value }, context) => {
  const expectsBoolean = key !== "workspace.timezone";
  if (expectsBoolean !== (typeof value === "boolean")) {
    context.addIssue({
      code: "custom",
      message: expectsBoolean ? "This preference requires a boolean value." : "Timezone must be a string.",
      path: ["value"],
    });
  }
});
const analyticsQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(365).default(30),
});

export function registerWorkspaceRoutes(
  app: FastifyInstance,
  database: AgencyDatabase | null,
  aiRouter: AIProviderRouter,
) {
  const requireSession = async (request: Parameters<typeof authenticate>[1], reply: Parameters<typeof authenticate>[2]) =>
    authenticate(database, request, reply);

  app.get("/api/v1/leads", { preHandler: requireSession }, async (request, reply) => {
    const query = z.object({ status: leadStatusSchema.optional(), limit: limitSchema }).safeParse(request.query);
    if (!query.success) return reply.code(400).send({ error: "INVALID_LEADS_QUERY" });
    const leads = await database!.lead.findMany({
      where: {
        workspaceId: request.auth!.workspaceId,
        ...(query.data.status ? { status: query.data.status } : {}),
      },
      include: {
        business: {
          select: { id: true, name: true, category: true, city: true, country: true, officialWebsite: true, websiteStatus: true },
        },
        eligibility: { select: { status: true, jurisdiction: true, evaluatedAt: true } },
      },
      orderBy: [{ score: "desc" }, { updatedAt: "desc" }],
      take: query.data.limit,
    });
    return reply.send({ leads });
  });

  app.patch(
    "/api/v1/leads/:leadId/status",
    { preHandler: requireSession },
    async (request, reply) => {
      const params = z.object({ leadId: z.string().min(1).max(120) }).safeParse(request.params);
      const body = z.object({ status: leadStatusSchema }).safeParse(request.body);
      if (!params.success || !body.success) return reply.code(400).send({ error: "INVALID_LEAD_UPDATE" });

      const workspaceId = request.auth!.workspaceId;
      const updated = await database!.lead.updateMany({
        where: { id: params.data.leadId, workspaceId },
        data: { status: body.data.status },
      });
      if (!updated.count) return reply.code(404).send({ error: "LEAD_NOT_FOUND" });
      await database!.auditLog.create({
        data: {
          workspaceId,
          userId: request.auth!.userId,
          action: "lead.status_changed",
          targetType: "Lead",
          targetId: params.data.leadId,
          details: { status: body.data.status },
        },
      });
      return reply.send({ id: params.data.leadId, status: body.data.status });
    },
  );

  app.get("/api/v1/research", { preHandler: requireSession }, async (request, reply) => {
    const query = z.object({ limit: limitSchema }).safeParse(request.query);
    if (!query.success) return reply.code(400).send({ error: "INVALID_RESEARCH_QUERY" });
    const reports = await database!.researchReport.findMany({
      where: { workspaceId: request.auth!.workspaceId },
      include: { business: { select: { id: true, name: true, category: true, city: true, country: true } } },
      orderBy: { createdAt: "desc" },
      take: query.data.limit,
    });
    return reply.send({ reports });
  });

  app.post("/api/v1/research", { preHandler: requireSession }, async (request, reply) => {
    const parsed = researchBriefSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "INVALID_RESEARCH_BRIEF" });
    const workspaceId = request.auth!.workspaceId;
    const business = await database!.business.findFirst({
      where: { id: parsed.data.businessId, workspaceId },
      select: { id: true },
    });
    if (!business) return reply.code(404).send({ error: "BUSINESS_NOT_FOUND" });

    const report = await database!.researchReport.create({
      data: {
        workspaceId,
        businessId: business.id,
        report: {
          type: "research-brief",
          status: "DRAFT",
          focus: parsed.data.focus,
          note: "This is an operator-authored brief, not verified research.",
        },
      },
    });
    await database!.auditLog.create({
      data: {
        workspaceId,
        userId: request.auth!.userId,
        action: "research.brief_created",
        targetType: "ResearchReport",
        targetId: report.id,
      },
    });
    return reply.code(201).send({ report });
  });

  app.get("/api/v1/outreach/eligibility", { preHandler: requireSession }, async (request, reply) => {
    const query = z.object({ limit: limitSchema }).safeParse(request.query);
    if (!query.success) return reply.code(400).send({ error: "INVALID_ELIGIBILITY_QUERY" });
    const checks = await database!.outreachEligibility.findMany({
      where: { workspaceId: request.auth!.workspaceId },
      include: {
        lead: {
          select: {
            id: true,
            status: true,
            business: { select: { id: true, name: true, city: true, country: true } },
          },
        },
      },
      orderBy: { evaluatedAt: "desc" },
      take: query.data.limit,
    });
    return reply.send({ checks });
  });

  app.post("/api/v1/outreach/eligibility", { preHandler: requireSession }, async (request, reply) => {
    const parsed = outreachCheckSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "INVALID_ELIGIBILITY_CHECK" });
    const workspaceId = request.auth!.workspaceId;
    const lead = await database!.lead.findFirst({
      where: { id: parsed.data.leadId, workspaceId },
      select: { id: true },
    });
    if (!lead) return reply.code(404).send({ error: "LEAD_NOT_FOUND" });

    const reasons = [
      ...(parsed.data.contactSource ? [] : ["Contact source needs operator verification."]),
      ...(parsed.data.lawfulBasis ? [] : ["Lawful basis needs operator verification."]),
      "A qualified person must review jurisdiction-specific rules before any outreach.",
    ];
    const check = await database!.outreachEligibility.upsert({
      where: { leadId: lead.id },
      create: {
        workspaceId,
        leadId: lead.id,
        jurisdiction: parsed.data.jurisdiction,
        contactSource: parsed.data.contactSource,
        lawfulBasis: parsed.data.lawfulBasis,
        status: "REVIEW_REQUIRED",
        reasons,
      },
      update: {
        jurisdiction: parsed.data.jurisdiction,
        contactSource: parsed.data.contactSource,
        lawfulBasis: parsed.data.lawfulBasis,
        status: "REVIEW_REQUIRED",
        reasons,
        evaluatedAt: new Date(),
      },
    });
    await database!.auditLog.create({
      data: {
        workspaceId,
        userId: request.auth!.userId,
        action: "outreach.eligibility_reviewed",
        targetType: "OutreachEligibility",
        targetId: check.id,
      },
    });
    return reply.send({ check });
  });

  app.get("/api/v1/inbox", { preHandler: requireSession }, async (request, reply) => {
    const query = z.object({ unreadOnly: z.enum(["true", "false"]).default("false"), limit: limitSchema }).safeParse(request.query);
    if (!query.success) return reply.code(400).send({ error: "INVALID_INBOX_QUERY" });
    const notifications = await database!.notification.findMany({
      where: {
        workspaceId: request.auth!.workspaceId,
        ...(query.data.unreadOnly === "true" ? { readAt: null } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: query.data.limit,
    });
    return reply.send({ notifications });
  });

  app.patch("/api/v1/inbox/:notificationId/read", { preHandler: requireSession }, async (request, reply) => {
    const params = z.object({ notificationId: z.string().min(1).max(120) }).safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: "INVALID_NOTIFICATION_ID" });
    const workspaceId = request.auth!.workspaceId;
    const updated = await database!.notification.updateMany({
      where: { id: params.data.notificationId, workspaceId, readAt: null },
      data: { readAt: new Date() },
    });
    if (!updated.count) return reply.code(404).send({ error: "UNREAD_NOTIFICATION_NOT_FOUND" });
    await database!.auditLog.create({
      data: {
        workspaceId,
        userId: request.auth!.userId,
        action: "notification.marked_read",
        targetType: "Notification",
        targetId: params.data.notificationId,
      },
    });
    return reply.code(204).send();
  });

  app.get("/api/v1/customers", { preHandler: requireSession }, async (request, reply) => {
    const query = z.object({ limit: limitSchema }).safeParse(request.query);
    if (!query.success) return reply.code(400).send({ error: "INVALID_CUSTOMERS_QUERY" });
    const customers = await database!.customer.findMany({
      where: { workspaceId: request.auth!.workspaceId },
      include: {
        business: { select: { id: true, name: true, category: true, city: true, country: true, officialWebsite: true } },
        _count: { select: { projects: true } },
      },
      orderBy: { createdAt: "desc" },
      take: query.data.limit,
    });
    return reply.send({ customers });
  });

  app.post("/api/v1/customers", { preHandler: requireSession }, async (request, reply) => {
    const parsed = customerSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "INVALID_CUSTOMER_REQUEST" });
    const workspaceId = request.auth!.workspaceId;
    const business = await database!.business.findFirst({
      where: { id: parsed.data.businessId, workspaceId },
      select: { id: true },
    });
    if (!business) return reply.code(404).send({ error: "BUSINESS_NOT_FOUND" });

    const customer = await database!.customer.upsert({
      where: { businessId: business.id },
      create: { workspaceId, businessId: business.id },
      update: {},
      include: { business: { select: { id: true, name: true, city: true, country: true } } },
    });
    await database!.auditLog.create({
      data: {
        workspaceId,
        userId: request.auth!.userId,
        action: "customer.created_or_confirmed",
        targetType: "Customer",
        targetId: customer.id,
      },
    });
    return reply.code(201).send({ customer });
  });

  app.get("/api/v1/projects", { preHandler: requireSession }, async (request, reply) => {
    const query = z.object({ limit: limitSchema }).safeParse(request.query);
    if (!query.success) return reply.code(400).send({ error: "INVALID_PROJECTS_QUERY" });
    const projects = await database!.websiteProject.findMany({
      where: { workspaceId: request.auth!.workspaceId },
      include: {
        customer: { include: { business: { select: { id: true, name: true, city: true, country: true } } } },
        _count: { select: { deployments: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: query.data.limit,
    });
    return reply.send({ projects });
  });

  app.post("/api/v1/projects", { preHandler: requireSession }, async (request, reply) => {
    const parsed = projectSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "INVALID_PROJECT_REQUEST" });
    const workspaceId = request.auth!.workspaceId;
    const customer = await database!.customer.findFirst({
      where: { id: parsed.data.customerId, workspaceId },
      select: { id: true },
    });
    if (!customer) return reply.code(404).send({ error: "CUSTOMER_NOT_FOUND" });

    const project = await database!.websiteProject.create({
      data: { workspaceId, customerId: customer.id, name: parsed.data.name },
    });
    await database!.auditLog.create({
      data: {
        workspaceId,
        userId: request.auth!.userId,
        action: "project.created",
        targetType: "WebsiteProject",
        targetId: project.id,
      },
    });
    return reply.code(201).send({ project });
  });

  app.post("/api/v1/website-studio/blueprint", { preHandler: requireSession }, async (request, reply) => {
    const parsed = blueprintSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "INVALID_BLUEPRINT_REQUEST" });
    const workspaceId = request.auth!.workspaceId;
    const project = await database!.websiteProject.findFirst({
      where: { id: parsed.data.projectId, workspaceId },
      include: { customer: { include: { business: { select: { name: true, category: true, city: true, country: true } } } } },
    });
    if (!project) return reply.code(404).send({ error: "PROJECT_NOT_FOUND" });

    const workflow = await database!.workflowExecution.create({
      data: {
        workspaceId,
        workflow: "website-blueprint",
        status: "RUNNING",
        input: { projectId: project.id, brief: parsed.data.brief },
        startedAt: new Date(),
      },
    });
    try {
      const completion = await aiRouter.complete({
        taskType: "website_blueprint",
        workflowId: workflow.id,
        messages: [
          {
            role: "system",
            content: "Create a practical website blueprint from the supplied customer brief. Separate assumptions from requirements, propose a page structure and visual direction, and do not claim that a website has been built or deployed.",
          },
          {
            role: "user",
            content: JSON.stringify({
              customer: project.customer.business,
              projectName: project.name,
              brief: parsed.data.brief,
            }),
          },
        ],
      });
      await database!.$transaction(async (transaction) => {
        await transaction.workflowExecution.update({
          where: { id: workflow.id },
          data: { status: "SUCCEEDED", output: { blueprint: completion.text }, completedAt: new Date() },
        });
        await transaction.aIUsage.createMany({
          data: completion.attempts.map((attempt) => ({
            workspaceId,
            requestedProvider: completion.requestedProvider,
            actualProvider: attempt.provider,
            model: attempt.model,
            taskType: completion.taskType,
            workflowId: workflow.id,
            latencyMs: attempt.latencyMs,
            inputTokens: attempt.provider === completion.actualProvider ? completion.inputTokens : undefined,
            outputTokens: attempt.provider === completion.actualProvider ? completion.outputTokens : undefined,
            retryCount: attempt.retryCount,
            fallbackLevel: attempt.fallbackLevel,
            error: attempt.error,
          })),
        });
        await transaction.auditLog.create({
          data: {
            workspaceId,
            userId: request.auth!.userId,
            action: "website.blueprint_generated",
            targetType: "WebsiteProject",
            targetId: project.id,
          },
        });
      });
      return reply.send({ workflowId: workflow.id, blueprint: completion.text, projectId: project.id });
    } catch (error) {
      await database!.workflowExecution.update({
        where: { id: workflow.id },
        data: {
          status: "FAILED",
          error: error instanceof Error ? error.name : "UnknownError",
          completedAt: new Date(),
        },
      });
      if (error instanceof AIContentRefusedError) {
        return reply.code(422).send({ error: "AI_PROVIDER_REFUSED_REQUEST" });
      }
      if (error instanceof AIProvidersExhaustedError) {
        return reply.code(503).send({
          error: "AI_PROVIDERS_UNAVAILABLE",
          attempted: error.attempts.map(({ provider, error: reason }) => ({ provider, reason })),
        });
      }
      throw error;
    }
  });

  app.get("/api/v1/deployments", { preHandler: requireSession }, async (request, reply) => {
    const query = z.object({ limit: limitSchema }).safeParse(request.query);
    if (!query.success) return reply.code(400).send({ error: "INVALID_DEPLOYMENTS_QUERY" });
    const deployments = await database!.deployment.findMany({
      where: { workspaceId: request.auth!.workspaceId },
      include: {
        project: {
          select: {
            id: true,
            name: true,
            status: true,
            customer: { select: { business: { select: { name: true } } } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: query.data.limit,
    });
    return reply.send({ deployments });
  });

  app.get("/api/v1/analytics", { preHandler: requireSession }, async (request, reply) => {
    const query = analyticsQuerySchema.safeParse(request.query);
    if (!query.success) return reply.code(400).send({ error: "INVALID_ANALYTICS_QUERY" });
    const workspaceId = request.auth!.workspaceId;
    const since = new Date(Date.now() - query.data.days * 24 * 60 * 60 * 1000);
    const [businesses, leads, customers, projects, deployments, workflows] = await Promise.all([
      database!.business.count({ where: { workspaceId, createdAt: { gte: since } } }),
      database!.lead.count({ where: { workspaceId, createdAt: { gte: since } } }),
      database!.customer.count({ where: { workspaceId, createdAt: { gte: since } } }),
      database!.websiteProject.count({ where: { workspaceId, createdAt: { gte: since } } }),
      database!.deployment.count({ where: { workspaceId, createdAt: { gte: since } } }),
      database!.workflowExecution.count({ where: { workspaceId, queuedAt: { gte: since } } }),
    ]);
    return reply.send({
      periodDays: query.data.days,
      since: since.toISOString(),
      activity: { businessesDiscovered: businesses, leadsCreated: leads, customersAdded: customers, projectsOpened: projects, deploymentsRecorded: deployments, workflowsQueued: workflows },
    });
  });

  app.get("/api/v1/automations", { preHandler: requireSession }, async (request, reply) => {
    const query = z.object({ limit: limitSchema }).safeParse(request.query);
    if (!query.success) return reply.code(400).send({ error: "INVALID_AUTOMATIONS_QUERY" });
    const workflows = await database!.workflowExecution.findMany({
      where: { workspaceId: request.auth!.workspaceId },
      orderBy: { queuedAt: "desc" },
      take: query.data.limit,
    });
    return reply.send({ workflows });
  });

  app.post("/api/v1/automations", { preHandler: requireSession }, async (request, reply) => {
    const parsed = automationSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "INVALID_AUTOMATION_REQUEST" });
    const workflow = await database!.workflowExecution.create({
      data: {
        workspaceId: request.auth!.workspaceId,
        workflow: parsed.data.workflow,
        status: "QUEUED",
        input: { targetId: parsed.data.targetId ?? null },
      },
    });
    await database!.auditLog.create({
      data: {
        workspaceId: request.auth!.workspaceId,
        userId: request.auth!.userId,
        action: "automation.queued",
        targetType: "WorkflowExecution",
        targetId: workflow.id,
      },
    });
    return reply.code(202).send({ workflow, message: "Queued for the workflow worker; it has not run yet." });
  });

  app.get("/api/v1/activity", { preHandler: requireSession }, async (request, reply) => {
    const query = z.object({ limit: limitSchema }).safeParse(request.query);
    if (!query.success) return reply.code(400).send({ error: "INVALID_ACTIVITY_QUERY" });
    const events = await database!.auditLog.findMany({
      where: { workspaceId: request.auth!.workspaceId },
      include: { user: { select: { email: true } } },
      orderBy: { createdAt: "desc" },
      take: query.data.limit,
    });
    return reply.send({ events });
  });

  app.get("/api/v1/settings", { preHandler: requireSession }, async (request, reply) => {
    const settings = await database!.systemSetting.findMany({
      where: {
        workspaceId: request.auth!.workspaceId,
        key: { in: ["workspace.timezone", "workflow.manualApproval", "notifications.digestEnabled"] },
      },
      orderBy: { key: "asc" },
    });
    return reply.send({ settings });
  });

  app.put("/api/v1/settings", { preHandler: requireSession }, async (request, reply) => {
    if (!["OWNER", "ADMINISTRATOR"].includes(request.auth!.role)) {
      return reply.code(403).send({ error: "WORKSPACE_ADMIN_REQUIRED" });
    }
    const parsed = settingSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "INVALID_SETTING" });
    const workspaceId = request.auth!.workspaceId;
    const setting = await database!.systemSetting.upsert({
      where: { workspaceId_key: { workspaceId, key: parsed.data.key } },
      create: { workspaceId, key: parsed.data.key, value: parsed.data.value },
      update: { value: parsed.data.value },
    });
    await database!.auditLog.create({
      data: {
        workspaceId,
        userId: request.auth!.userId,
        action: "workspace.setting_updated",
        targetType: "SystemSetting",
        targetId: setting.id,
        details: { key: setting.key },
      },
    });
    return reply.send({ setting });
  });
}
