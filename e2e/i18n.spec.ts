import { expect, test } from "./fixtures";

const counterReply = {
  type: "counter_recommendations",
  status: "ok",
  opponent: { id: 82, english_name: "Mordekaiser", display_name: "铁男" },
  position: "top",
  recommendations: [{
    champion: { id: 19, english_name: "Warwick", display_name: "狼人" },
    category: "statistical_counter",
    matchup_win_rate: 55.7,
    matchup_games: 1000,
    player_games: null,
    assessment: "favorable",
    reason: "返回的对局中胜率最高。",
  }],
  message: "根据 OP.GG 数据，我推荐：",
  limitations: [],
};

const counterLine = "Counters: Warwick 55.7% (1,000 games)";

test("defaults to English and switches to Simplified Chinese", async ({ page, context }) => {
  const bodies: unknown[] = [];
  await page.route("**/api/agent", (route) => {
    bodies.push(route.request().postDataJSON());
    return route.fulfill({ json: counterReply });
  });
  await page.goto("/");

  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { level: 1, name: "Chat" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Aatrox build vs Olaf top" })).toBeVisible();

  await page.getByLabel("Language").selectOption("zh-CN");
  await expect(page.getByRole("heading", { level: 1, name: "聊天" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "剑魔打奥拉夫怎么出装" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
  await expect(page.getByRole("link", { name: "资料", exact: true })).toBeVisible();
  expect((await context.cookies()).find((cookie) => cookie.name === "locale")?.value).toBe("zh-CN");

  await page.getByLabel("消息").fill("上路铁男");
  await page.getByRole("button", { name: "发送" }).click();
  await expect(page.getByText("克制英雄：狼人 (Warwick) 55.7%（1,000 场）")).toBeVisible();
  expect(bodies.at(-1)).toMatchObject({ locale: "zh-CN" });

  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "聊天" })).toBeVisible();
  await expect(page).toHaveTitle("chatbpt");
});

test("switching language keeps the current conversation", async ({ page }) => {
  await page.route("**/api/agent", (route) => route.fulfill({ json: counterReply }));
  await page.goto("/");
  await page.getByLabel("Message").fill("上路铁男");
  await page.getByLabel("Message").press("Enter");
  await expect(page.getByText(counterLine)).toBeVisible();

  await page.getByLabel("Language").selectOption("zh-CN");
  await expect(page.getByRole("heading", { level: 1, name: "聊天" })).toBeVisible();
  await expect(page.getByText(counterLine)).toBeVisible();
});

test.describe("with a Chinese browser", () => {
  test.use({ locale: "zh-CN" });

  test("uses Simplified Chinese by default", async ({ page }) => {
    await page.goto("/profile");
    await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
    await expect(page.getByRole("heading", { level: 1, name: "资料" })).toBeVisible();
    await expect(page.getByLabel("游戏名")).toBeVisible();
  });
});

test("analysis is requested in the selected language and flags a mismatch", async ({ page, context }) => {
  await context.addCookies([{ name: "locale", value: "zh-CN", url: "http://127.0.0.1:3100" }]);
  const bodies: unknown[] = [];
  await page.route("**/api/analysis", (route) => {
    bodies.push(route.request().postDataJSON());
    return route.fulfill({ json: { analysis: "### 当前排位\n黄金 II" } });
  });
  await page.goto("/profile");

  await page.getByLabel("游戏名").fill("Tekindar666");
  await page.getByLabel("标签").fill("8848");
  await page.getByRole("button", { name: "生成分析" }).click();
  await expect(page.getByRole("heading", { name: "当前排位" })).toBeVisible();
  expect(bodies.at(-1)).toMatchObject({ locale: "zh-CN" });

  await page.getByLabel("语言").selectOption("en");
  await expect(page.getByText("This analysis is in 简体中文. Regenerate it to get it in English.")).toBeVisible();
});
