import { expect, test } from "./fixtures";

const player = { game_name: "Tekindar666", tag_line: "8848", region: "NA" };
const saved = {
  player,
  analysis: "### 当前排位\n黄金 II，46 LP。\n\n| 英雄 | 场次 |\n| --- | --- |\n| 塞拉斯 (Sylas) | 16 |",
};

test("generates, saves, and reloads an analysis", async ({ page }) => {
  const bodies: unknown[] = [];
  await page.route("**/api/analysis", (route) => {
    bodies.push(route.request().postDataJSON());
    return route.fulfill({ json: { analysis: saved.analysis } });
  });
  await page.goto("/profile");

  await page.getByLabel("Game name").fill("  Tekindar666 ");
  await page.getByLabel("Tag").fill("#8848");
  await page.getByRole("button", { name: "Generate analysis" }).click();

  await expect(page.getByRole("heading", { name: "Analysis · Tekindar666#8848 (NA)" })).toBeVisible();
  await expect(page.getByText("黄金 II，46 LP。")).toBeVisible();
  await expect(page.getByRole("heading", { name: "当前排位" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "塞拉斯 (Sylas)" })).toBeVisible();
  expect(bodies).toEqual([{ player, model: "gpt-6.1-sol", locale: "en" }]);

  await page.reload();
  await expect(page.getByText("黄金 II，46 LP。")).toBeVisible();
  await expect(page.getByLabel("Game name")).toHaveValue("Tekindar666");
  await expect(page.getByLabel("Tag")).toHaveValue("8848");
  await expect(page.getByRole("button", { name: "Regenerate analysis" })).toBeVisible();
});

test("requires both name and tag, and splits a pasted Riot ID", async ({ page }) => {
  await page.goto("/profile");

  const generate = page.getByRole("button", { name: "Generate analysis" });
  await page.getByLabel("Game name").fill("Tekindar666");
  await expect(generate).toBeDisabled();

  await page.getByLabel("Game name").fill("Tekindar666#8848");
  await expect(page.getByLabel("Game name")).toHaveValue("Tekindar666");
  await expect(page.getByLabel("Tag")).toHaveValue("8848");
  await expect(generate).toBeEnabled();
});

test("a whitespace-only tag cannot be submitted", async ({ page }) => {
  await page.goto("/profile");

  await page.getByLabel("Game name").fill("Tekindar666");
  await page.getByLabel("Tag").fill("#  ");
  await expect(page.getByRole("button", { name: "Generate analysis" })).toBeDisabled();
});

test("a failed request keeps the old analysis and the typed ID", async ({ page }) => {
  await page.addInitScript((value) => {
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem("chatbpt.profile", value);
      sessionStorage.setItem("seeded", "1");
    }
  }, JSON.stringify(saved));
  await page.route("**/api/analysis", (route) => route.fulfill({
    status: 502, json: { error: "could not get user data. pls try again" },
  }));
  await page.goto("/profile");

  const name = page.getByLabel("Game name");
  await expect(name).toHaveValue("Tekindar666");
  await name.fill("Typo");
  await page.getByLabel("Tag").fill("0000");
  await page.getByRole("button", { name: "Regenerate analysis" }).click();

  await expect(page.getByRole("main").getByRole("alert")).toContainText("Could not create the analysis");
  await expect(name).toHaveValue("Typo");
  await expect(page.getByLabel("Tag")).toHaveValue("0000");
  await expect(page.getByRole("heading", { name: "Analysis · Tekindar666#8848 (NA)" })).toBeVisible();
});

test("analysis uses and records the selected model", async ({ page }) => {
  const bodies: unknown[] = [];
  await page.route("**/api/analysis", (route) => {
    bodies.push(route.request().postDataJSON());
    return route.fulfill({ json: { analysis: saved.analysis } });
  });
  await page.goto("/profile");

  await page.getByRole("navigation", { name: "Main" }).getByLabel("Model").selectOption("gpt-6.2-sol");
  await page.getByLabel("Game name").fill("Tekindar666");
  await page.getByLabel("Tag").fill("8848");
  await page.getByRole("button", { name: "Generate analysis" }).click();

  await expect(page.getByRole("heading", { name: "Analysis · Tekindar666#8848 (NA) · GPT-6.2-Sol" })).toBeVisible();
  expect(bodies).toEqual([{ player, model: "gpt-6.2-sol", locale: "en" }]);
});

test("shows progress while analyzing", async ({ page }) => {
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/analysis", async (route) => {
    await waiting;
    await route.fulfill({ json: { analysis: saved.analysis } });
  });
  await page.goto("/profile");

  await page.getByLabel("Game name").fill("Tekindar666");
  await page.getByLabel("Tag").fill("8848");
  await page.getByRole("button", { name: "Generate analysis" }).click();
  await expect(page.getByRole("button", { name: "Analyzing…" })).toBeDisabled();
  await expect(page.getByText("15–30 seconds")).toHaveCount(0);

  release();
  await expect(page.getByText("黄金 II，46 LP。")).toBeVisible();
});

test("clear removes the saved profile", async ({ page }) => {
  await page.addInitScript((value) => {
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem("chatbpt.profile", value);
      sessionStorage.setItem("seeded", "1");
    }
  }, JSON.stringify(saved));
  await page.goto("/profile");

  await page.getByRole("button", { name: "Clear" }).click();
  await expect(page.getByText("黄金 II，46 LP。")).toHaveCount(0);
  await expect(page.getByLabel("Game name")).toHaveValue("");
  await expect(page.getByLabel("Tag")).toHaveValue("");
  expect(await page.evaluate(() => localStorage.getItem("chatbpt.profile"))).toBeNull();
});

test("chat sends the saved player, and the navbar links both pages", async ({ page }) => {
  await page.addInitScript((value) => {
    localStorage.setItem("chatbpt.profile", value);
  }, JSON.stringify(saved));
  const bodies: unknown[] = [];
  await page.route("**/api/agent", (route) => {
    bodies.push(route.request().postDataJSON());
    return route.fulfill({ status: 502, json: { error: "x" } });
  });
  await page.goto("/");

  await expect(page.getByText("Playing as Tekindar666#8848 (NA)")).toBeVisible();
  await page.getByLabel("Message").fill("上路盲选推荐什么？");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  expect(bodies).toEqual([{
    messages: [{ role: "user", content: "上路盲选推荐什么？" }],
    player,
    model: "gpt-6.1-sol",
    locale: "en",
  }]);

  const nav = page.getByRole("navigation", { name: "Main" });
  await nav.getByRole("link", { name: "Profile" }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(nav.getByRole("link", { name: "Profile" })).toHaveAttribute("aria-current", "page");
  await nav.getByRole("link", { name: "Chat" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("chat preloads the saved player's profile", async ({ page }) => {
  await page.addInitScript((value) => localStorage.setItem("chatbpt.profile", value), JSON.stringify(saved));
  const warmed: unknown[] = [];
  await page.route("**/api/warm", (route) => {
    warmed.push(route.request().postDataJSON());
    return route.fulfill({ status: 204 });
  });
  await page.goto("/");
  await expect.poll(() => warmed).toEqual([{ player }]);
});

test("ignores corrupted saved data", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("chatbpt.profile", "{not json"));
  await page.goto("/");
  await expect(page.getByText("No Riot ID saved.")).toBeVisible();
});
