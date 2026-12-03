import "server-only";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { McpError } from "@modelcontextprotocol/sdk/types.js";
import { parseOpggText } from "./text-format";

const OPGG_URL = "https://mcp-api.op.gg/mcp";
const CALL_TIMEOUT_MS = 10_000;

export class OpggToolError extends Error {}

let connection: Promise<Client> | null = null;

async function connect() {
  const client = new Client({ name: "chatbpt", version: "0.1.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(OPGG_URL)));
  client.onclose = () => {
    connection = null;
  };
  return client;
}

async function getClient() {
  connection ??= connect();
  try {
    return await connection;
  } catch (error) {
    connection = null;
    throw error;
  }
}

async function callOnce(name: string, args: Record<string, unknown>, signal?: AbortSignal) {
  const client = await getClient();
  const result = await client.callTool(
    { name, arguments: { client_app: "chatbpt/0.1.0", ...args } },
    undefined,
    { timeout: CALL_TIMEOUT_MS, signal },
  );
  const content = Array.isArray(result.content) ? result.content : [];
  const text = content.find((part) => part.type === "text")?.text ?? "";
  if (result.isError) throw new OpggToolError(text || `${name} failed`);
  return parseOpggText(text);
}

export async function callOpgg(name: string, args: Record<string, unknown>, signal?: AbortSignal) {
  try {
    return await callOnce(name, args, signal);
  } catch (error) {
    if (error instanceof OpggToolError || error instanceof McpError || signal?.aborted) throw error;
    connection = null;
    return callOnce(name, args, signal);
  }
}
