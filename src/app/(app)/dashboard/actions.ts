"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import {
  SESSION_COOKIE_NAME,
  resolveSession,
  revokeSession,
} from "@/server/auth/session";
import { clearSessionCookie } from "@/server/auth/current";
import { recordAudit } from "@/server/audit/log";

/** Server action: log the current user out and clear their session. */
export async function logoutAction(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE_NAME)?.value;
  const session = await resolveSession(token);
  if (session) {
    await revokeSession(session.sessionId);
    await recordAudit({
      action: "auth.logout",
      tenantId: session.activeTenantId,
      actorId: session.userId,
    });
  }
  await clearSessionCookie();
  redirect("/login");
}
