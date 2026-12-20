import { redirect } from "next/navigation";
import { getWorkspaceSession } from "../lib/session";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const session = await getWorkspaceSession();
  if (session.status === "authenticated") redirect("/");
  return <LoginForm />;
}
