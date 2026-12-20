export const MCP_SERVERS = ["food", "im", "dineout"] as const;
export type McpServer = (typeof MCP_SERVERS)[number];

export const isMcpServer = (value: unknown): value is McpServer => MCP_SERVERS.includes(value as McpServer);
