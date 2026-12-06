import { test as base } from "@playwright/test";
import { AUTH_COOKIE, createToken } from "../src/lib/auth/token";
import { E2E_PASSWORD } from "./auth";

export { expect } from "@playwright/test";

/** Signs in and stubs background calls so mocked tests never reach OpenAI or OP.GG. */
export const test = base.extend({
  page: async ({ page, context }, provide) => {
    await context.addCookies([
      { name: AUTH_COOKIE, value: createToken(E2E_PASSWORD), url: "http://127.0.0.1:3100" },
    ]);
    await page.route("**/api/summary", (route) => route.fulfill({ status: 502, json: { error: "stub" } }));
    await page.route("**/api/warm", (route) => route.fulfill({ status: 204 }));
    await provide(page);
  },
});
