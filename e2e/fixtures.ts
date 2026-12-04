import { test as base } from "@playwright/test";

export { expect } from "@playwright/test";

/** Stubs background calls so mocked tests never reach OpenAI or OP.GG. */
export const test = base.extend({
  page: async ({ page }, provide) => {
    await page.route("**/api/summary", (route) => route.fulfill({ status: 502, json: { error: "stub" } }));
    await page.route("**/api/warm", (route) => route.fulfill({ status: 204 }));
    await provide(page);
  },
});
