/** Shared helpers for server actions. */

/** True if the thrown value is a Next.js redirect (which must be re-thrown). */
export function isRedirect(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "digest" in err &&
    typeof (err as { digest?: unknown }).digest === "string" &&
    ((err as { digest: string }).digest.startsWith("NEXT_REDIRECT") ||
      (err as { digest: string }).digest === "NEXT_NOT_FOUND")
  );
}

export function messageOf(err: unknown): string {
  // Surface the first Zod validation message rather than the raw JSON blob.
  if (
    typeof err === "object" &&
    err !== null &&
    "issues" in err &&
    Array.isArray((err as { issues?: unknown }).issues)
  ) {
    const issues = (err as { issues: Array<{ message?: string }> }).issues;
    if (issues[0]?.message) return issues[0].message;
  }
  return err instanceof Error ? err.message : "Something went wrong.";
}
