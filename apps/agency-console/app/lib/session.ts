import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

const sessionSchema = z.object({
  user: z.object({
    id: z.string(),
    email: z.email(),
    role: z.enum(["OWNER", "ADMINISTRATOR", "OPERATOR"]),
    displayName: z.string().nullable(),
  }),
  workspaceId: z.string(),
  workspaceName: z.string(),
});

type SessionState =
  | {
      status: "authenticated";
      user: z.infer<typeof sessionSchema>["user"];
      workspaceName: string;
    }
  | { status: "unauthenticated" }
  | { status: "unavailable" };

export async function getWorkspaceSession(): Promise<SessionState> {
  const cookieStore = await cookies();
  if (!cookieStore.has("agency_session")) return { status: "unauthenticated" };

  const baseUrl = process.env.AGENCY_API_URL ?? "http://127.0.0.1:4000";
  try {
    const response = await fetch(new URL("/api/v1/auth/me", baseUrl), {
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
      headers: { cookie: cookieStore.toString() },
    });
    if (response.status === 401) return { status: "unauthenticated" };
    if (!response.ok) return { status: "unavailable" };

    const parsed = sessionSchema.safeParse(await response.json());
    if (!parsed.success) return { status: "unavailable" };
    return {
      status: "authenticated",
      user: parsed.data.user,
      workspaceName: parsed.data.workspaceName,
    };
  } catch {
    return { status: "unavailable" };
  }
}

export async function requireWorkspaceSession() {
  const session = await getWorkspaceSession();
  if (session.status === "unauthenticated") redirect("/login");
  if (session.status === "unavailable") {
    throw new Error("Could not verify the workspace session. Protected content is blocked.");
  }
  return { user: session.user, workspaceName: session.workspaceName };
}
