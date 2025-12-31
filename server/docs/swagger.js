/**
 * Swagger/OpenAPI documentation setup
 */

const swaggerJsdoc = require('swagger-jsdoc');
const swaggerUi = require('swagger-ui-express');
const path = require('path');

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'MythicMobs AI Generator API',
      version: '1.0.0',
      description: 'API for generating MythicMobs YAML configurations using AI',
      contact: {
        name: 'API Support',
        email: 'support@mythicmobs.ai'
      }
    },
    servers: [
      {
        url: process.env.API_BASE_URL || 'http://localhost:5000',
        description: process.env.NODE_ENV === 'production' ? 'Production server' : 'Development server'
      }
    ]
  },
  apis: [
    path.join(__dirname, '../server.js'),
    path.join(__dirname, 'openapi.yaml')
  ]
};

const swaggerSpec = swaggerJsdoc(options);

/**
 * Setup Swagger UI for API documentation
 * @param {Express} app - Express application instance
 */
function setupSwagger(app) {
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
    customCss: '.swagger-ui .topbar { display: none }',
    customSiteTitle: 'MythicMobs API Documentation'
  }));

  // JSON endpoint for OpenAPI spec
  app.get('/api-docs.json', (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.send(swaggerSpec);
  });
}

module.exports = { setupSwagger, swaggerSpec };

