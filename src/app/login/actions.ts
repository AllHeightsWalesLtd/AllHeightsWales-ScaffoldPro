"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { loginSchema } from "@/lib/validation";
import { login, LoginError } from "@/server/auth/login";
import { setSessionCookie } from "@/server/auth/current";

export interface LoginState {
  error?: string;
}

/** Server action backing the login form. */
export async function loginAction(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: "Enter a valid email and password." };
  }

  const hdrs = await headers();

  try {
    const result = await login({
      email: parsed.data.email,
      password: parsed.data.password,
      userAgent: hdrs.get("user-agent"),
      ipAddress: hdrs.get("x-forwarded-for"),
    });
    await setSessionCookie(result.token);
  } catch (err) {
    if (err instanceof LoginError) {
      return { error: "Invalid email or password." };
    }
    throw err;
  }

  redirect("/dashboard");
}
