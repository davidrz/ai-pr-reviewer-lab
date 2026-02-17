/**
 * Configuration Module
 * ====================
 * Architecture Decision: Centralized configuration with validation.
 *
 * - Loads environment variables via dotenv at startup
 * - Validates that all required variables are present
 * - Exports a frozen config object to prevent runtime mutation
 * - This module is the ONLY place env vars are read — all other modules
 *   import from here, enabling easy swap to AWS SSM/Secrets Manager later.
 */

import dotenv from 'dotenv';
import { ConfigError } from '../utils/errors.js';

// Load .env file — in production/Lambda, env vars are injected directly
dotenv.config();

/**
 * Validates that all required environment variables are set.
 * Throws a ConfigError listing every missing variable.
 */
function validateEnv(requiredVars) {
    const missing = requiredVars.filter((key) => !process.env[key]);
    if (missing.length > 0) {
        throw new ConfigError(
            `Missing required environment variables: ${missing.join(', ')}. ` +
            'Copy .env.example to .env and fill in the values.'
        );
    }
}

// These must be set before the app can start
const REQUIRED_VARS = ['GITHUB_TOKEN', 'ANTHROPIC_API_KEY'];

validateEnv(REQUIRED_VARS);

/**
 * Frozen application configuration.
 * All modules should import { config } from '../config/index.js'
 */
const config = Object.freeze({
    github: {
        token: process.env.GITHUB_TOKEN,
    },
    claude: {
        apiKey: process.env.ANTHROPIC_API_KEY,
        // Cost awareness: default to Sonnet for cost efficiency (~$3/M input tokens)
        // Switch to Opus ($15/M input tokens) only when deeper reasoning is needed.
        model: process.env.CLAUDE_MODEL || 'claude-sonnet-4-20250514',
        maxTokens: parseInt(process.env.CLAUDE_MAX_TOKENS || '4096', 10),
    },
    app: {
        logLevel: process.env.LOG_LEVEL || 'info',
        outputDir: process.env.OUTPUT_DIR || './output',
    },
});

export { config };
