import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/api/agent": ["./.agents/skills/chinese-champion-aliases/SKILL.md"],
  },
};

export default nextConfig;
