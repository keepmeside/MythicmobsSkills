const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const { StdioClientTransport } = require("@modelcontextprotocol/sdk/client/stdio.js");
const logger = require("../utils/logger");

/**
 * Generic MCP Client wrapper for Stdio servers.
 */
class McpGenericClient {
    /**
     * @param {string} serverName - Log friendly name
     * @param {string} command - Executable (e.g. 'npx', 'node', 'docker')
     * @param {string[]} args - Arguments
     * @param {object} env - Environment variables
     */
    constructor(serverName, command, args, env = {}) {
        this.serverName = serverName;
        this.command = command;
        this.args = args;
        this.transport = new StdioClientTransport({
            command: command,
            args: args,
            env: { ...process.env, ...env, PATH: process.env.PATH } // inherit PATH
        });
        this.client = new Client(
            { name: "mythic-mcp-client", version: "1.0.0" },
            { capabilities: {} }
        );
        this.isConnected = false;
    }

    async connect() {
        if (this.isConnected) return;
        try {
            logger.info(`[MCP:${this.serverName}] Connecting`, {
                command: this.command,
                args: this.args,
            });
            await this.client.connect(this.transport);
            this.isConnected = true;
            logger.info(`[MCP:${this.serverName}] Connected.`);

            // List tools to verify
            const tools = await this.client.listTools();
            logger.info(`[MCP:${this.serverName}] Available Tools`, {
                tools: tools.tools.map(t => t.name),
            });
        } catch (e) {
            logger.error(`[MCP:${this.serverName}] Connection Failed`, {
                error: e?.message || String(e),
            });
            this.isConnected = false;
        }
    }

    /**
     * Call a tool on this server
     * @param {string} name 
     * @param {object} args 
     */
    async callTool(name, args) {
        if (!this.isConnected) {
            throw new Error(`MCP Server ${this.serverName} is not connected.`);
        }
        try {
            const result = await this.client.callTool({
                name: name,
                arguments: args
            });
            return result;
        } catch (e) {
            logger.error(`[MCP:${this.serverName}] Tool Call Error`, {
                tool: name,
                error: e?.message || String(e),
            });
            throw e;
        }
    }
}

module.exports = McpGenericClient;
