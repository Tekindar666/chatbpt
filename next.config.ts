import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@openai/codex-sdk"],
  outputFileTracingIncludes: {
    "/api/agent": ["./.agents/skills/chinese-champion-aliases/SKILL.md"],
  },
};

export default nextConfig;
