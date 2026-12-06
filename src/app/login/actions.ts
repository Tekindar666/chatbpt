"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AUTH_COOKIE, SESSION_SECONDS, createToken, passwordMatches } from "@/lib/auth/token";

export type LoginState = { error: boolean };

export async function login(_state: LoginState, formData: FormData): Promise<LoginState> {
  const password = process.env.APP_PASSWORD;
  const input = formData.get("password");
  if (!password || typeof input !== "string" || !passwordMatches(input, password)) {
    return { error: true };
  }

  (await cookies()).set(AUTH_COOKIE, createToken(password), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
  redirect("/");
}
