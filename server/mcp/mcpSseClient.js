const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const { SSEClientTransport } = require("@modelcontextprotocol/sdk/client/sse.js");
const { EventSource } = require("eventsource");
// Note: Node.js 18+ has global EventSource but SDK might require 'eventsource' package polyfill if strict.
// We will try global first. If fails, we install eventsource.

class McpSseClient {
    constructor(url) {
        this.url = url;
        this.transport = new SSEClientTransport(new URL(url), {
            eventSourceInit: {
                // headers if needed
            }
        });
        this.client = new Client(
            { name: "mythic-mcp-sse-client", version: "1.0.0" },
            { capabilities: {} }
        );
        this.isConnected = false;
    }

    async connect() {
        if (this.isConnected) return;
        try {
            console.log(`[MCP-SSE] Connecting to ${this.url}...`);
            await this.client.connect(this.transport);
            this.isConnected = true;
            console.log(`[MCP-SSE] Connected.`);
        } catch (e) {
            console.error(`[MCP-SSE] Connection Failed:`, e);
            throw e;
        }
    }

    async callTool(name, args) {
        if (!this.isConnected) await this.connect();
        return await this.client.callTool({ name, arguments: args });
    }
}

module.exports = McpSseClient;
