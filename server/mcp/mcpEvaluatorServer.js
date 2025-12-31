#!/usr/bin/env node
const { Server } = require("@modelcontextprotocol/sdk/server/index.js");
const { StdioServerTransport } = require("@modelcontextprotocol/sdk/server/stdio.js");
const { CallToolRequestSchema, ListToolsRequestSchema } = require("@modelcontextprotocol/sdk/types.js");
const { validateWithAuditor } = require("./auditor");
const OpenAI = require("openai");

const BASE_URL = process.env.TROLLLLM_BASE_URL || "https://chat.trollllm.xyz/v1";
const API_KEY = process.env.TROLLLLM_API_KEY || process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY;

// Initialize OpenAI client for validation
// OpenAI Removed for Deterministic Rule-Based Evaluator

// Create MCP Server
const server = new Server(
    {
        name: "mcp-evaluator",
        version: "1.0.0",
    },
    {
        capabilities: {
            tools: {},
        },
    }
);

// List Tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
        tools: [
            {
                name: "evaluate_yaml",
                description: "Validate and fix MythicMobs YAML code using strict wiki standards.",
                inputSchema: {
                    type: "object",
                    properties: {
                        yaml: {
                            type: "string",
                            description: "The YAML content to validate"
                        },
                        context: {
                            type: "string",
                            description: "Optional wiki context to aid validation"
                        }
                    },
                    required: ["yaml"]
                }
            }
        ]
    };
});

// Call Tools
server.setRequestHandler(CallToolRequestSchema, async (request) => {
    switch (request.params.name) {
        case "evaluate_yaml": {
            const yaml = String(request.params.arguments?.yaml || "");
            const ctx = String(request.params.arguments?.context || "");

            if (!yaml) {
                throw new Error("YAML content is required");
            }

            console.error("[MCP-Evaluator] Validating YAML (Rule-Based)..."); // Stderr for logging

            try {
                const autoFixEngine = require('./api/autoFixEngine');

                // 1. Check for issues
                const initialIssues = autoFixEngine.evaluate(yaml);

                // 2. Auto-Fix if needed (Aggressive mode)
                // The user asked for "Auto-Fix Engine".
                // Here we run it directly.
                const fixResult = autoFixEngine.apply(yaml);

                return {
                    content: [
                        {
                            type: "text",
                            text: JSON.stringify({
                                isValid: fixResult.issues.length === 0, // Simplified valid check
                                errors: fixResult.issues.map(i => i.message),
                                yaml: fixResult.yaml,
                                _meta: {
                                    fixed: fixResult.fixed,
                                    rules_applied: fixResult.issues.length
                                }
                            }, null, 2)
                        }
                    ]
                };
            } catch (err) {
                return {
                    content: [
                        {
                            type: "text",
                            text: JSON.stringify({
                                isValid: false,
                                errors: [`Evaluator Internal Error: ${err.message}`],
                                yaml: yaml
                            })
                        }
                    ],
                    isError: true
                };
            }
        }
        default:
            throw new Error("Unknown tool");
    }
});

// Start Server
async function main() {
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error("MCP Evaluator Server running on Stdio");
}

main().catch((error) => {
    console.error("Server error:", error);
    process.exit(1);
});
