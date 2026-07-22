"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { acceptQuote, declineQuote } from "@/server/quotes/quotes";
import { messageOf } from "@/lib/action-utils";

export interface AcceptState {
  error?: string;
  acceptedJobRef?: string;
}

export async function acceptQuoteAction(
  _prev: AcceptState,
  formData: FormData,
): Promise<AcceptState> {
  const token = String(formData.get("token") ?? "");
  const hdrs = await headers();
  try {
    const { jobReference } = await acceptQuote(
      token,
      {
        signerName: String(formData.get("signerName") ?? ""),
        signerEmail: String(formData.get("signerEmail") ?? ""),
        poReference: String(formData.get("poReference") ?? ""),
        signatureData: String(formData.get("signatureData") ?? ""),
      },
      {
        ipAddress: hdrs.get("x-forwarded-for"),
        userAgent: hdrs.get("user-agent"),
      },
    );
    revalidatePath(`/quote/${token}`);
    return { acceptedJobRef: jobReference };
  } catch (err) {
    return { error: messageOf(err) };
  }
}

export async function declineQuoteAction(formData: FormData): Promise<void> {
  const token = String(formData.get("token") ?? "");
  await declineQuote(token, String(formData.get("reason") ?? "") || undefined);
  revalidatePath(`/quote/${token}`);
}
