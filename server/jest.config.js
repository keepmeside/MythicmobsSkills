/**
 * Jest configuration
 * Supports both JS and TS files during gradual migration
 */

module.exports = {
  testEnvironment: 'node',
  
  // Transform TypeScript files
  transform: {
    '^.+\\.tsx?$': ['ts-jest', { tsconfig: 'tsconfig.json' }]
  },
  
  // Module file extensions
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json', 'node'],
  
  coveragePathIgnorePatterns: [
    '/node_modules/',
    '/test/',
    '/db_data/',
    '/logs/',
    '/mcp-memory/',
    '/dist/',
    '/types/'
  ],
  testPathIgnorePatterns: [
    '/node_modules/',
    '/mcp-memory/',
    '/dist/'
  ],
  collectCoverageFrom: [
    '**/*.{js,ts}',
    '!**/*.d.ts',
    '!**/node_modules/**',
    '!**/test/**',
    '!**/mcp-memory/**',
    '!**/dist/**',
    '!**/types/**',
    '!jest.config.js',
    '!server.js'
  ],
  coverageThreshold: {
    global: {
      branches: 50,
      functions: 50,
      lines: 50,
      statements: 50
    }
  },
  testMatch: [
    '**/__tests__/**/*.{js,ts}',
    '**/?(*.)+(spec|test).{js,ts}'
  ],
  // No global setup file in production-clean tree
  setupFilesAfterEnv: []
};




