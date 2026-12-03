import type { Page, Route } from "@playwright/test";
import { expect, test } from "./fixtures";

const champion = (id: number, english_name: string, display_name: string) => ({
  id, english_name, display_name,
});

const counterReply = {
  type: "counter_recommendations",
  status: "ok",
  opponent: champion(82, "Mordekaiser", "铁男"),
  position: "top",
  recommendations: [{
    champion: champion(19, "Warwick", "狼人"),
    category: "statistical_counter",
    matchup_win_rate: 55.7,
    matchup_games: 1000,
    player_games: null,
    assessment: "favorable",
    reason: "返回的对局中胜率最高。",
  }],
  message: "根据 OP.GG 数据，我推荐：",
  limitations: ["历史胜率不保证个人结果。"],
};

const counterLine = "Counters: Warwick 55.7% (1,000 games)";
const PIXEL = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

const blindReply = {
  type: "blind_pick_recommendations",
  status: "ok",
  opponent: null,
  position: "top",
  recommendations: [{
    champion: champion(86, "Garen", "盖伦"),
    category: "both",
    personal_record: { games: 4, wins: 3, win_rate: 75 },
    role_win_rate: 52.1,
    role_games: 20000,
    difficulty: 2,
    ban: {
      champion: champion(85, "Kennen", "凯南"),
      pick_win_rate: 46.2,
      matchup_games: 900,
      reason: "远程消耗压制盖伦。",
    },
    reason: "个人胜率最高，且容易上手。",
  }],
  message: "上路盲选推荐：",
  limitations: [],
};

async function mockAgent(page: Page, handler: (route: Route) => Promise<void>) {
  const bodies: unknown[] = [];
  await page.route("**/api/agent", async (route) => {
    bodies.push(route.request().postDataJSON());
    await handler(route);
  });
  return bodies;
}

test("keeps a conversation and sends it as context", async ({ page }) => {
  const replies = [counterReply, blindReply];
  const bodies = await mockAgent(page, (route) => route.fulfill({ json: replies.shift() }));
  await page.goto("/");

  const examples = page.getByRole("listitem").filter({ hasText: "How do I counter Olaf top?" });
  await expect(examples).toBeVisible();

  const input = page.getByLabel("Message");
  await input.fill("  上路铁男怎么打？ Tekindar666#8848 NA  ");
  await page.getByRole("button", { name: "Send" }).click();

  await expect(page.getByText(counterLine)).toBeVisible();
  await expect(page.locator("strong", { hasText: "Warwick" })).toBeVisible();
  await expect(examples).toHaveCount(0);
  await expect(input).toHaveValue("");
  expect(bodies).toEqual([{
    messages: [{ role: "user", content: "上路铁男怎么打？ Tekindar666#8848 NA" }],
    model: "gpt-6.1-sol",
    locale: "en",
  }]);

  await input.fill("那盲选呢？");
  await input.press("Enter");

  await expect(page.getByRole("heading", { name: "Garen · Pool pick + accessible pick" })).toBeVisible();
  await expect(page.getByText(counterLine)).toBeVisible();
  await expect(page.getByRole("heading", { name: "You" })).toHaveCount(2);
  await expect(page.getByRole("heading", { name: "Assistant" })).toHaveCount(2);

  const second = bodies.at(-1) as { messages: { role: string; content: string }[] };
  expect(second.messages.map((message) => message.role)).toEqual(["user", "assistant", "user"]);
  expect(second.messages[1].content).toContain("Counters: **Warwick** 55.7% (1,000 games)");
  expect(second.messages[2]).toEqual({ role: "user", content: "那盲选呢？" });
});

test("renders Markdown but not raw HTML from the model", async ({ page }) => {
  await mockAgent(page, (route) => route.fulfill({ json: {
    ...counterReply,
    message: "**重点** <img src=x onerror=\"window.hacked = true\"> <b>raw</b>",
  } }));
  await page.goto("/");
  await page.getByLabel("Message").fill("上路铁男");
  await page.getByLabel("Message").press("Enter");

  const reply = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Assistant" }) });
  await expect(reply.locator("strong", { hasText: "重点" })).toBeVisible();
  await expect(reply.locator("em").first()).toBeVisible();
  await expect(reply.locator("img, b")).toHaveCount(0);
  expect(await page.evaluate(() => "hacked" in window)).toBe(false);
});

test("the selected model is sent, shown, and remembered", async ({ page }) => {
  const bodies = await mockAgent(page, (route) => route.fulfill({ json: counterReply }));
  await page.goto("/");

  const model = page.getByRole("navigation", { name: "Main" }).getByLabel("Model");
  await expect(model).toHaveValue("gpt-6.1-sol");
  await expect(model.locator("option")).toHaveText([
    "GPT-6.2-Sol", "GPT-6.1-Sol", "GPT-6.1 Terra", "GPT-6-Sol", "GPT-6-Luna", "GPT-5.6-Luna",
  ]);

  await model.selectOption("gpt-6-luna");
  await page.getByLabel("Message").fill("上路铁男");
  await page.getByLabel("Message").press("Enter");
  await expect(page.getByRole("heading", { name: "Assistant · GPT-6-Luna" })).toBeVisible();
  expect(bodies.at(-1)).toMatchObject({ model: "gpt-6-luna" });

  await page.reload();
  await expect(model).toHaveValue("gpt-6-luna");
});

test("an unknown saved model falls back to the default", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("chatbpt.model", JSON.stringify("gpt-6.2-astra")));
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Main" }).getByLabel("Model")).toHaveValue("gpt-6.1-sol");
});

test("shows a summary above the reply once it arrives", async ({ page }) => {
  await mockAgent(page, (route) => route.fulfill({ json: counterReply }));
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => { release = resolve; });
  const summaryBodies: unknown[] = [];
  await page.route("**/api/summary", async (route) => {
    summaryBodies.push(route.request().postDataJSON());
    await waiting;
    await route.fulfill({ json: { summary: "Pick Warwick: 55.7% against Mordekaiser." } });
  });
  await page.goto("/");
  await page.getByLabel("Message").fill("上路铁男");
  await page.getByLabel("Message").press("Enter");

  await expect(page.getByText(counterLine)).toBeVisible();
  await expect(page.getByText("Summarizing…")).toBeVisible();
  expect(summaryBodies).toEqual([{ response: counterReply, locale: "en", model: "gpt-6.1-sol" }]);

  release();
  await expect(page.getByText("Pick Warwick: 55.7% against Mordekaiser.")).toBeVisible();
  await expect(page.getByText("Summarizing…")).toHaveCount(0);
});

test("a failed summary disappears without an error", async ({ page }) => {
  await mockAgent(page, (route) => route.fulfill({ json: counterReply }));
  await page.goto("/");
  await page.getByLabel("Message").fill("上路铁男");
  await page.getByLabel("Message").press("Enter");

  await expect(page.getByText(counterLine)).toBeVisible();
  await expect(page.getByText("Summarizing…")).toHaveCount(0);
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
});

test("clarifications are not summarized", async ({ page }) => {
  let summarized = false;
  await page.route("**/api/summary", (route) => {
    summarized = true;
    return route.fulfill({ status: 502, json: {} });
  });
  await mockAgent(page, (route) => route.fulfill({ json: {
    type: "counter_recommendations", status: "needs_clarification", opponent: null, position: null,
    recommendations: [], message: "Which lane are you playing?", limitations: [],
  } }));
  await page.goto("/");
  await page.getByLabel("Message").fill("铁男");
  await page.getByLabel("Message").press("Enter");

  await expect(page.getByText("Which lane are you playing?")).toBeVisible();
  await expect(page.getByText("Summarizing…")).toHaveCount(0);
  expect(summarized).toBe(false);
});

test("shows a build card with icons, without a summary, and sends it back as text", async ({ page }) => {
  let summarized = false;
  await page.route("**/api/summary", (route) => {
    summarized = true;
    return route.fulfill({ status: 502, json: {} });
  });
  const icons: string[] = [];
  await page.route("https://ddragon.leagueoflegends.com/**", (route) => {
    icons.push(route.request().url());
    return route.fulfill({ contentType: "image/png", body: Buffer.from(PIXEL, "base64") });
  });
  const cdn = "https://ddragon.leagueoflegends.com/cdn/16.23.1/img";
  const entry = (name: string, icon: string | null = null) => ({ name, icon });
  const bodies = await mockAgent(page, (route) => route.fulfill({ json: {
    type: "build_recommendation", status: "ok",
    champion: champion(266, "Aatrox", "亚托克斯"), opponent: champion(2, "Olaf", "奥拉夫"), position: "top",
    build: {
      portraits: { champion: `${cdn}/champion/Aatrox.png`, opponent: `${cdn}/champion/Olaf.png` },
      runes: { primary_tree: entry("Precision"), primary: [entry("Conqueror"), entry("Triumph")],
        secondary_tree: entry("Resolve"), secondary: [entry("Bone Plating")], games: 928, win_rate: 51.94 },
      spells: { entries: [entry("Flash"), entry("Ignite")], games: 1883, win_rate: 51.41 },
      starter: { entries: [entry("Doran's Blade"), entry("Health Potion"), entry("Health Potion")],
        games: 1660, win_rate: 51.02 },
      boots: null,
      core: { entries: [entry("Eclipse", `${cdn}/item/6692.png`), entry("Sundered Sky"), entry("Death's Dance")],
        games: 119, win_rate: 57.14 },
      skill_priority: { entries: [entry("Q"), entry("E"), entry("W")], games: 1751, win_rate: 54.88 },
      lane_advantage: "champion", play_style: "aggressive", tip: null,
    },
    message: "Aatrox build against Olaf in top:",
    limitations: ["Builds are the most played choices in OP.GG ranked games."],
  } }));
  await page.goto("/");
  await page.getByLabel("Message").fill("我选剑魔，出装呢？");
  await page.getByLabel("Message").press("Enter");

  const card = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Assistant" }) });
  await expect(card.getByRole("definition").filter({ hasText: "Eclipse" })).toContainText("119 games, 57.1% win");
  await expect(card.getByText("2× Health Potion")).toBeVisible();
  await expect(card.locator("img")).toHaveCount(3);
  expect(icons.sort()).toEqual([`${cdn}/champion/Aatrox.png`, `${cdn}/champion/Olaf.png`, `${cdn}/item/6692.png`]);
  await expect(page.getByText("Summarizing…")).toHaveCount(0);
  expect(summarized).toBe(false);

  await page.getByLabel("Message").fill("符文呢？");
  await page.getByLabel("Message").press("Enter");
  await expect(page.getByRole("heading", { name: "Assistant" })).toHaveCount(2);
  const second = bodies.at(-1) as { messages: { role: string; content: string }[] };
  expect(second.messages[1].content).toContain("Items: Eclipse → Sundered Sky → Death's Dance (119 games, 57.1% win)");
  expect(second.messages[1].content).not.toContain("ddragon");
});

test("user messages stay plain text", async ({ page }) => {
  await mockAgent(page, (route) => route.fulfill({ json: counterReply }));
  await page.goto("/");
  await page.getByLabel("Message").fill("**not bold**");
  await page.getByLabel("Message").press("Enter");

  await expect(page.getByText("**not bold**", { exact: true })).toBeVisible();
});

test("sends only the last 10 messages", async ({ page }) => {
  const bodies = await mockAgent(page, (route) => route.fulfill({ json: counterReply }));
  await page.goto("/");

  const input = page.getByLabel("Message");
  for (let turn = 1; turn <= 6; turn++) {
    await input.fill(`question ${turn}`);
    await input.press("Enter");
    await expect(page.getByRole("heading", { name: "Assistant" })).toHaveCount(turn);
  }

  const last = bodies.at(-1) as { messages: { role: string; content: string }[] };
  expect(last.messages).toHaveLength(10);
  expect(last.messages[0]).toEqual({ role: "assistant", content: expect.any(String) });
  expect(last.messages.at(-1)).toEqual({ role: "user", content: "question 6" });
  await expect(page.getByText("question 1", { exact: true })).toBeVisible();
});

test("new chat clears the conversation", async ({ page }) => {
  const bodies = await mockAgent(page, (route) => route.fulfill({ json: counterReply }));
  await page.goto("/");

  const newChat = page.getByRole("button", { name: "New chat" });
  await expect(newChat).toBeDisabled();
  await page.getByLabel("Message").fill("上路铁男");
  await page.getByLabel("Message").press("Enter");
  await expect(page.getByText(counterLine)).toBeVisible();

  await newChat.click();
  await expect(page.getByText(counterLine)).toHaveCount(0);
  await page.getByLabel("Message").fill("上路盲选");
  await page.getByLabel("Message").press("Enter");
  await expect(page.getByRole("heading", { name: "Assistant" })).toHaveCount(1);
  expect(bodies.at(-1)).toEqual({
    messages: [{ role: "user", content: "上路盲选" }],
    model: "gpt-6.1-sol",
    locale: "en",
  });
});

test("reload clears the conversation", async ({ page }) => {
  await mockAgent(page, (route) => route.fulfill({ json: counterReply }));
  await page.goto("/");
  await page.getByLabel("Message").fill("上路铁男");
  await page.getByLabel("Message").press("Enter");
  await expect(page.getByText(counterLine)).toBeVisible();

  await page.reload();
  await expect(page.getByText(counterLine)).toHaveCount(0);
});

test("Shift+Enter adds a line, and empty messages are not sent", async ({ page }) => {
  const bodies = await mockAgent(page, (route) => route.fulfill({ json: counterReply }));
  await page.goto("/");

  const input = page.getByLabel("Message");
  const send = page.getByRole("button", { name: "Send" });
  await expect(send).toBeDisabled();
  await input.fill("   ");
  await input.press("Enter");
  await expect(send).toBeDisabled();

  await input.fill("first line");
  await input.press("Shift+Enter");
  await input.pressSequentially("second line");
  await expect(input).toHaveValue("first line\nsecond line");
  expect(bodies).toHaveLength(0);
});

test("blocks duplicate submits while pending", async ({ page }) => {
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => { release = resolve; });
  const bodies = await mockAgent(page, async (route) => {
    await waiting;
    await route.fulfill({ json: counterReply });
  });
  await page.goto("/");

  const input = page.getByLabel("Message");
  await input.fill("上路铁男");
  await input.press("Enter");
  await expect(page.getByRole("status")).toContainText("Thinking");
  await expect(page.getByRole("button", { name: "Sending…" })).toBeDisabled();
  await expect(input).toHaveJSProperty("readOnly", true);
  await input.press("Enter");
  expect(bodies).toHaveLength(1);

  release();
  await expect(page.getByText(counterLine)).toBeVisible();
});

test("a failed message returns to the box and leaves the conversation intact", async ({ page }) => {
  let fail = false;
  const bodies = await mockAgent(page, (route) => fail
    ? route.fulfill({ status: 502, json: { error: "upstream secret detail" } })
    : route.fulfill({ json: counterReply }));
  await page.goto("/");

  const input = page.getByLabel("Message");
  await input.fill("上路铁男");
  await input.press("Enter");
  await expect(page.getByRole("heading", { name: "Assistant" })).toHaveCount(1);

  fail = true;
  await input.fill("那中路呢？");
  await input.press("Enter");

  await expect(page.getByRole("main").getByRole("alert")).toContainText("Could not get recommendations");
  await expect(page.getByText("upstream secret detail")).toHaveCount(0);
  await expect(input).toHaveValue("那中路呢？");
  await expect(input).toBeEditable();
  await expect(page.getByRole("heading", { name: "You" })).toHaveCount(1);

  fail = false;
  await input.press("Enter");
  await expect(page.getByRole("heading", { name: "Assistant" })).toHaveCount(2);
  const retry = bodies.at(-1) as { messages: { role: string }[] };
  expect(retry.messages.map((message) => message.role)).toEqual(["user", "assistant", "user"]);
});

test("rejects a malformed success reply", async ({ page }) => {
  await mockAgent(page, (route) => route.fulfill({ json: { message: "unvalidated" } }));
  await page.goto("/");

  await page.getByLabel("Message").fill("上路铁男");
  await page.getByRole("button", { name: "Send" }).click();

  await expect(page.getByRole("main").getByRole("alert")).toContainText("invalid reply");
  await expect(page.getByText("unvalidated")).toHaveCount(0);
});

test("live backend returns a validated reply @live", async ({ page }) => {
  test.skip(!process.env.LIVE_E2E, "Set LIVE_E2E=1 to use real model and OP.GG quota.");
  test.setTimeout(180_000);
  await page.goto("/");

  await page.getByLabel("Message").fill("上路盲选推荐什么？");
  const response = page.waitForResponse("**/api/agent", { timeout: 150_000 });
  await page.getByRole("button", { name: "Send" }).click();

  expect((await response).status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Assistant" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
});
