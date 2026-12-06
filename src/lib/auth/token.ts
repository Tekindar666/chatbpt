import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const AUTH_COOKIE = "auth";
export const SESSION_SECONDS = 14 * 24 * 60 * 60;

function sign(expiresAt: string, secret: string): string {
  return createHmac("sha256", secret).update(expiresAt).digest("base64url");
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

export function createToken(secret: string, now = Date.now()): string {
  const expiresAt = String(now + SESSION_SECONDS * 1000);
  return `${expiresAt}.${sign(expiresAt, secret)}`;
}

export function verifyToken(token: string | undefined, secret: string | undefined, now = Date.now()): boolean {
  if (!token || !secret) return false;
  const [expiresAt, signature, ...rest] = token.split(".");
  if (!expiresAt || !signature || rest.length > 0) return false;
  const signed = timingSafeEqual(digest(signature), digest(sign(expiresAt, secret)));
  return signed && Number(expiresAt) > now;
}

export function passwordMatches(input: string, password: string | undefined): boolean {
  if (!password) return false;
  return timingSafeEqual(digest(input), digest(password));
}
