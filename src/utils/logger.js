/**
 * Logging Utility
 * ===============
 * Architecture Decision: Structured logging via Winston.
 *
 * - JSON format in production for machine parsing (CloudWatch, Datadog, etc.)
 * - Colorized pretty-print in development for DX
 * - Log level controlled via LOG_LEVEL env var
 * - All modules import this single logger instance for consistency
 * - In a future Lambda deployment, replace transports with CloudWatch
 */

import winston from 'winston';

const { combine, timestamp, printf, colorize, errors, json } = winston.format;

/**
 * Human-readable format for local development.
 */
const devFormat = combine(
    colorize({ all: true }),
    timestamp({ format: 'HH:mm:ss' }),
    errors({ stack: true }),
    printf(({ timestamp, level, message, stack, ...meta }) => {
        const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
        return `${timestamp} [${level}] ${stack || message}${metaStr}`;
    })
);

/**
 * Machine-readable JSON format for production / cloud environments.
 */
const prodFormat = combine(
    timestamp(),
    errors({ stack: true }),
    json()
);

const isProduction = process.env.NODE_ENV === 'production';

const logger = winston.createLogger({
    level: process.env.LOG_LEVEL || 'info',
    format: isProduction ? prodFormat : devFormat,
    defaultMeta: { service: 'ai-pr-reviewer' },
    transports: [
        new winston.transports.Console(),
    ],
});

export { logger };
