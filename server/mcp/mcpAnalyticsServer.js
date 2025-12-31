#!/usr/bin/env node
/**
 * MCP Analytics Server
 * Exposes analytics data through MCP protocol
 */

const { Server } = require("@modelcontextprotocol/sdk/server/index.js");
const { StdioServerTransport } = require("@modelcontextprotocol/sdk/server/stdio.js");
const { CallToolRequestSchema, ListToolsRequestSchema } = require("@modelcontextprotocol/sdk/types.js");
const analytics = require("../analytics");

// Create MCP Server
const server = new Server(
    {
        name: "mcp-analytics",
        version: "1.0.0",
    },
    {
        capabilities: {
            tools: {},
        },
    }
);

// Initialize analytics
let analyticsReady = false;
(async () => {
    try {
        await analytics.init();
        analyticsReady = true;
        console.error("[MCP Analytics] Analytics initialized");
    } catch (error) {
        console.error("[MCP Analytics] Failed to initialize analytics:", error.message);
    }
})();

// List Tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
        tools: [
            {
                name: "get_stats",
                description: "Get overall analytics statistics for a time range",
                inputSchema: {
                    type: "object",
                    properties: {
                        timeRange: {
                            type: "string",
                            enum: ["1d", "7d", "30d"],
                            description: "Time range for statistics (1d, 7d, 30d)",
                            default: "7d"
                        }
                    }
                }
            },
            {
                name: "get_generations",
                description: "Get generation history with pagination",
                inputSchema: {
                    type: "object",
                    properties: {
                        limit: {
                            type: "number",
                            description: "Number of records to return",
                            default: 50
                        },
                        offset: {
                            type: "number",
                            description: "Offset for pagination",
                            default: 0
                        },
                        timeRange: {
                            type: "string",
                            enum: ["1d", "7d", "30d"],
                            description: "Time range filter",
                            default: "7d"
                        }
                    }
                }
            },
            {
                name: "get_popular_skills",
                description: "Get list of popular skills",
                inputSchema: {
                    type: "object",
                    properties: {
                        limit: {
                            type: "number",
                            description: "Number of skills to return",
                            default: 10
                        }
                    }
                }
            },
            {
                name: "get_common_errors",
                description: "Get list of common errors",
                inputSchema: {
                    type: "object",
                    properties: {
                        limit: {
                            type: "number",
                            description: "Number of errors to return",
                            default: 10
                        },
                        timeRange: {
                            type: "string",
                            enum: ["1d", "7d", "30d"],
                            description: "Time range filter",
                            default: "7d"
                        }
                    }
                }
            },
            {
                name: "get_model_performance",
                description: "Get model performance statistics",
                inputSchema: {
                    type: "object",
                    properties: {
                        timeRange: {
                            type: "string",
                            enum: ["1d", "7d", "30d"],
                            description: "Time range for statistics",
                            default: "7d"
                        }
                    }
                }
            },
            {
                name: "track_feedback",
                description: "Track user feedback for a generation",
                inputSchema: {
                    type: "object",
                    properties: {
                        generationId: {
                            type: "number",
                            description: "ID of the generation"
                        },
                        userScore: {
                            type: "number",
                            description: "User score (1-10)",
                            minimum: 1,
                            maximum: 10
                        },
                        feedbackText: {
                            type: "string",
                            description: "Optional feedback text"
                        },
                        wasEdited: {
                            type: "boolean",
                            description: "Whether the skill was edited",
                            default: false
                        }
                    },
                    required: ["generationId", "userScore"]
                }
            }
        ]
    };
});

// Handle Tool Calls
server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    if (!analyticsReady) {
        return {
            content: [
                {
                    type: "text",
                    text: JSON.stringify({
                        error: "Analytics not initialized"
                    }, null, 2)
                }
            ],
            isError: true
        };
    }

    try {
        switch (name) {
            case "get_stats": {
                const timeRange = args?.timeRange || "7d";
                const stats = await analytics.getStats(timeRange);
                
                return {
                    content: [
                        {
                            type: "text",
                            text: JSON.stringify({
                                timeRange,
                                totalGenerations: stats.totalGenerations?.count || 0,
                                successRate: stats.successRate ? {
                                    total: stats.successRate.total || 0,
                                    successful: stats.successRate.successful || 0,
                                    percentage: stats.successRate.total > 0 
                                        ? ((stats.successRate.successful / stats.successRate.total) * 100).toFixed(1) 
                                        : 0
                                } : null,
                                avgGenerationTime: stats.avgGenerationTime?.avg 
                                    ? Math.round(stats.avgGenerationTime.avg) 
                                    : null,
                                avgUserScore: stats.avgUserScore?.avg 
                                    ? parseFloat(stats.avgUserScore.avg.toFixed(1)) 
                                    : null,
                                topModels: stats.topModels || [],
                                topSkills: stats.topSkills || [],
                                commonErrors: stats.commonErrors || []
                            }, null, 2)
                        }
                    ]
                };
            }

            case "get_generations": {
                const limit = args?.limit || 50;
                const offset = args?.offset || 0;
                const timeRange = args?.timeRange || "7d";

                const { total, rows } = await analytics.getGenerations({ limit, offset, timeRange });

                return {
                    content: [
                        {
                            type: "text",
                            text: JSON.stringify({
                                total,
                                limit,
                                offset,
                                data: rows || []
                            }, null, 2)
                        }
                    ]
                };
            }

            case "get_popular_skills": {
                const limit = args?.limit || 10;
                
                const query = `
                    SELECT 
                        skill_name, generation_count, avg_user_score, 
                        last_generated, first_generated
                    FROM popular_skills 
                    ORDER BY generation_count DESC, avg_user_score DESC
                    LIMIT ?
                `;

                const data = await analytics.query(query, [limit]);

                return {
                    content: [
                        {
                            type: "text",
                            text: JSON.stringify({ data }, null, 2)
                        }
                    ]
                };
            }

            case "get_common_errors": {
                const limit = args?.limit || 10;
                const timeRange = args?.timeRange || "7d";
                
                const days = timeRange === "7d" ? 7 : timeRange === "30d" ? 30 : 1;

                const data = await analytics.query(
                    `
                    SELECT 
                        error_type, error_message, occurrence_count, skill_name, context, timestamp
                    FROM common_errors 
                    WHERE timestamp >= (CURRENT_TIMESTAMP - INTERVAL '${days} days')
                    ORDER BY occurrence_count DESC, timestamp DESC
                    LIMIT $1
                    `,
                    [limit]
                );

                return {
                    content: [
                        {
                            type: "text",
                            text: JSON.stringify({
                                timeRange,
                                data
                            }, null, 2)
                        }
                    ]
                };
            }

            case "get_model_performance": {
                const timeRange = args?.timeRange || "7d";
                
                const days = timeRange === "7d" ? 7 : timeRange === "30d" ? 30 : 1;

                const rows = await analytics.query(
                    `
                    SELECT 
                        model_used,
                        COUNT(*) as request_count,
                        AVG(generation_time_ms) as avg_generation_time_ms,
                        SUM(CASE WHEN success = 1 THEN 1 ELSE 0 END) * 100.0 / COUNT(*) as success_rate
                    FROM skill_generations 
                    WHERE timestamp >= (CURRENT_TIMESTAMP - INTERVAL '${days} days')
                    GROUP BY model_used
                    ORDER BY request_count DESC
                    `,
                    []
                );
                
                const data = rows.map(row => ({
                    model: row.model_used,
                    requestCount: Number(row.request_count) || 0,
                    avgGenerationTime: row.avg_generation_time_ms 
                        ? Math.round(Number(row.avg_generation_time_ms)) 
                        : null,
                    successRate: row.success_rate 
                        ? parseFloat(Number(row.success_rate).toFixed(1)) 
                        : null
                }));

                return {
                    content: [
                        {
                            type: "text",
                            text: JSON.stringify({
                                timeRange,
                                data
                            }, null, 2)
                        }
                    ]
                };
            }

            case "track_feedback": {
                const { generationId, userScore, feedbackText, wasEdited } = args;

                if (!generationId || userScore === undefined) {
                    throw new Error("Missing required fields: generationId, userScore");
                }

                await analytics.trackFeedback(
                    generationId,
                    userScore,
                    feedbackText || null,
                    wasEdited || false
                );

                // Update popular skills
                const db = analytics.getDb();
                if (db) {
                    const genQuery = `SELECT skill_name FROM skill_generations WHERE id = ?`;
                    const row = await analytics.queryOne(genQuery, [generationId]);
                    
                    if (row && row.skill_name) {
                        await analytics.updatePopularSkills(row.skill_name, userScore);
                    }
                }

                return {
                    content: [
                        {
                            type: "text",
                            text: JSON.stringify({
                                success: true,
                                message: "Feedback tracked successfully"
                            }, null, 2)
                        }
                    ]
                };
            }

            default:
                throw new Error(`Unknown tool: ${name}`);
        }
    } catch (error) {
        return {
            content: [
                {
                    type: "text",
                    text: JSON.stringify({
                        error: error.message,
                        stack: error.stack
                    }, null, 2)
                }
            ],
            isError: true
        };
    }
});

// Start server
async function main() {
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error("[MCP Analytics] Server running on stdio");
}

main().catch(console.error);


