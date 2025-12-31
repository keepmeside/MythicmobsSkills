## MCP Security & Network Model

This project uses MCP (Model Context Protocol) **only over stdio**, not over HTTP. That means:

- Custom MCP servers (`mcp/mcpAnalyticsServer.js`, `mcp/mcpEvaluatorServer.js`, local `mcp-memory`) communicate via **stdin/stdout pipes**.
- External MCP servers (`@modelcontextprotocol/server-filesystem`, `@modelcontextprotocol/server-github`) are launched with `npx` and also wired via stdio using the MCP SDK client.
- **No MCP endpoint is bound to a TCP port by default** in this repo.

Because of this, known HTTP‑layer issues in some MCP SDK versions (for example, missing DNS‑rebinding protection on HTTP servers) are **not exploitable** in this setup: there is no HTTP listener to attack.

### Threat model & recommendations

- **Keep MCP processes local**:
  - Do not wrap `@modelcontextprotocol/server-github` or other MCP servers behind an HTTP reverse proxy.
  - Do not expose MCP stdio processes over SSH/WS or similar without additional auth.
- **Limit environment for `npx`‑launched servers**:
  - We only pass the minimum required env vars (e.g., `GITHUB_PERSONAL_ACCESS_TOKEN` for GitHub).
  - Avoid injecting untrusted values into those env vars.
- **If you add new MCP servers**:
  - Prefer stdio transports (`StdioServerTransport` / `StdioClientTransport`) like existing code.
  - If you must use HTTP, bind to `127.0.0.1` only and put it behind an authenticated reverse proxy. Enable any SDK options related to allowed origins / host checks.

### Files involved

- `server/mcp/mcpClient.js`: wraps MCP stdio clients; **no TCP listeners**.
- `server/mcp/mcpManager.js`: starts filesystem, analytics, memory, and GitHub MCP servers via `node`/`npx` using stdio.
- `server/mcp/mcpAnalyticsServer.js`, `server/mcp/mcpEvaluatorServer.js`: custom MCP servers using `StdioServerTransport`.

This model keeps MCP traffic strictly local to the host process and avoids exposing MCP endpoints directly to the network.


