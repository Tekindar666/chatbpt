import { describe, expect, it } from "vitest";
import { SESSION_SECONDS, createToken, passwordMatches, verifyToken } from "./token";

const now = 1_700_000_000_000;

describe("verifyToken", () => {
  it("accepts a fresh token signed with the same secret", () => {
    expect(verifyToken(createToken("secret", now), "secret", now)).toBe(true);
  });

  it("rejects an expired token", () => {
    const token = createToken("secret", now);
    expect(verifyToken(token, "secret", now + SESSION_SECONDS * 1000)).toBe(false);
  });

  it("rejects a token signed with another secret", () => {
    expect(verifyToken(createToken("old", now), "new", now)).toBe(false);
  });

  it("rejects a token whose expiry was edited", () => {
    const [, signature] = createToken("secret", now).split(".");
    expect(verifyToken(`${now * 2}.${signature}`, "secret", now)).toBe(false);
  });

  it("rejects missing, malformed, and unconfigured cases", () => {
    expect(verifyToken(undefined, "secret", now)).toBe(false);
    expect(verifyToken("garbage", "secret", now)).toBe(false);
    expect(verifyToken(`${createToken("secret", now)}.extra`, "secret", now)).toBe(false);
    expect(verifyToken(createToken("", now), "", now)).toBe(false);
    expect(verifyToken(createToken("secret", now), undefined, now)).toBe(false);
  });
});

describe("passwordMatches", () => {
  it("matches only the exact password", () => {
    expect(passwordMatches("hunter2", "hunter2")).toBe(true);
    expect(passwordMatches("hunter", "hunter2")).toBe(false);
    expect(passwordMatches("", "hunter2")).toBe(false);
  });

  it("never matches when no password is configured", () => {
    expect(passwordMatches("", undefined)).toBe(false);
    expect(passwordMatches("", "")).toBe(false);
  });
});
