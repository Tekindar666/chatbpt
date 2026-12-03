import type { Locale } from "./locales";

const en = {
  meta: {
    title: "chatbpt",
    description: "League of Legends counter and blind-pick recommendations.",
  },
  nav: {
    chat: "Chat",
    profile: "Profile",
    model: "Model",
    language: "Language",
  },
  chat: {
    title: "Chat",
    newChat: "New chat",
    ephemeral: "This conversation lives only in this tab and is lost on reload.",
    playingAs: "Playing as",
    change: "Change",
    noRiotId: "No Riot ID saved.",
    setRiotId: "Set one on Profile",
    orInclude: ", or include it in your message.",
    hint: "Ask for a League of Legends counter or blind pick, including your lane. Follow-up questions remember this conversation.",
    conversation: "Conversation",
    you: "You",
    assistant: "Assistant",
    thinking: "Thinking…",
    summarizing: "Summarizing…",
    messageLabel: "Message",
    placeholder: "What should I pick?",
    followUpPlaceholder: "Ask a follow-up…",
    help: (max: number) =>
      `Enter to send · Shift+Enter for a new line · The last ${max} messages are sent as context`,
    send: "Send",
    sending: "Sending…",
    resend: "Your message is back in the box to resend.",
    errors: {
      invalidInput: "That message couldn't be sent. Try a shorter message or start a new chat.",
      server: "Could not get recommendations. Please try again.",
      invalidReply: "Received an invalid reply. Please try again.",
      timeout: "The request timed out. Please try again.",
      network: "Could not connect. Please try again.",
    },
  },
  profile: {
    title: "Profile",
    savedNote: "Saved only in this browser. Chat uses this Riot ID for recommendations.",
    gameName: "Game name",
    tag: "Tag",
    region: "Region",
    generate: "Generate analysis",
    regenerate: "Regenerate analysis",
    analyzing: "Analyzing…",
    analysis: "Analysis",
    clear: "Clear",
    useInChat: "Use it in chat →",
    otherLanguage: (language: string) =>
      `This analysis is in ${language}. Regenerate it to get it in English.`,
    errors: {
      invalidId: "Enter both your game name and tag, for example Faker and KR1.",
      failed: "Could not create the analysis. Check your Riot ID and region, then try again.",
    },
  },
  reply: {
    statisticalCounter: "Statistical counter",
    poolPick: "Pool pick",
    counterBoth: "Statistical counter + pool pick",
    accessiblePick: "Accessible pick",
    blindBoth: "Pool pick + accessible pick",
    assessments: { favorable: "favorable", even: "even", unfavorable: "unfavorable" },
    matchup: (rate: string, opponent: string, games: string, assessment: string) =>
      `**${rate}%** win rate against ${opponent} across ${games} games (${assessment})`,
    recordedGames: (games: number) => `Your recorded games: ${games}`,
    laneWinRate: (rate: string, games: string) => `Lane win rate: **${rate}%** across ${games} games`,
    record: (wins: number, games: number, rate: string) =>
      `Your record: ${wins}/${games} wins (**${rate}%**), not necessarily in this lane`,
    difficulty: (value: number) => `Difficulty: ${value}/10`,
    ban: (banned: string, pick: string, rate: string, games: string) =>
      `**Ban ${banned}**: ${pick} wins **${rate}%** against it across ${games} games.`,
    noBan: "No ban recommendation available.",
    limitations: "Limitations",
  },
};

export type Messages = typeof en;

const zhCN: Messages = {
  meta: {
    title: "chatbpt",
    description: "英雄联盟克制与盲选推荐。",
  },
  nav: {
    chat: "聊天",
    profile: "资料",
    model: "模型",
    language: "语言",
  },
  chat: {
    title: "聊天",
    newChat: "新对话",
    ephemeral: "对话仅保存在当前标签页，刷新后清空。",
    playingAs: "当前玩家",
    change: "修改",
    noRiotId: "尚未保存 Riot ID。",
    setRiotId: "前往资料页设置",
    orInclude: "，或在消息中注明。",
    hint: "询问英雄联盟的克制或盲选推荐，请说明你的分路。追问会记住本次对话。",
    conversation: "对话",
    you: "你",
    assistant: "助手",
    thinking: "思考中…",
    summarizing: "正在总结…",
    messageLabel: "消息",
    placeholder: "我该选什么？",
    followUpPlaceholder: "继续追问…",
    help: (max: number) => `Enter 发送 · Shift+Enter 换行 · 最近 ${max} 条消息会作为上下文发送`,
    send: "发送",
    sending: "发送中…",
    resend: "消息已放回输入框，可重新发送。",
    errors: {
      invalidInput: "消息无法发送。请缩短消息或开始新对话。",
      server: "无法获取推荐，请重试。",
      invalidReply: "收到的回复无效，请重试。",
      timeout: "请求超时，请重试。",
      network: "无法连接，请重试。",
    },
  },
  profile: {
    title: "资料",
    savedNote: "仅保存在此浏览器中。聊天会使用这个 Riot ID 进行推荐。",
    gameName: "游戏名",
    tag: "标签",
    region: "服务器",
    generate: "生成分析",
    regenerate: "重新生成分析",
    analyzing: "分析中…",
    analysis: "分析",
    clear: "清除",
    useInChat: "在聊天中使用 →",
    otherLanguage: (language: string) => `这份分析是${language}的。重新生成即可获得简体中文版本。`,
    errors: {
      invalidId: "请填写游戏名和标签，例如 Faker 和 KR1。",
      failed: "无法生成分析。请检查 Riot ID 和服务器后重试。",
    },
  },
  reply: {
    statisticalCounter: "数据克制",
    poolPick: "英雄池推荐",
    counterBoth: "数据克制 + 英雄池推荐",
    accessiblePick: "易上手推荐",
    blindBoth: "英雄池推荐 + 易上手推荐",
    assessments: { favorable: "优势", even: "均势", unfavorable: "劣势" },
    matchup: (rate: string, opponent: string, games: string, assessment: string) =>
      `对阵${opponent}胜率 **${rate}%**，共 ${games} 场（${assessment}）`,
    recordedGames: (games: number) => `你的记录场次：${games}`,
    laneWinRate: (rate: string, games: string) => `分路胜率 **${rate}%**，共 ${games} 场`,
    record: (wins: number, games: number, rate: string) =>
      `你的战绩：${games} 场 ${wins} 胜（**${rate}%**），不一定是该分路`,
    difficulty: (value: number) => `难度：${value}/10`,
    ban: (banned: string, pick: string, rate: string, games: string) =>
      `**禁用 ${banned}**：${pick}对其胜率 **${rate}%**，共 ${games} 场。`,
    noBan: "暂无禁用建议。",
    limitations: "局限",
  },
};

export const messages: Record<Locale, Messages> = { en, "zh-CN": zhCN };
