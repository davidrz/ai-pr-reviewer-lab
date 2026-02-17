/**
 * Error Handling Layer
 * ====================
 * Architecture Decision: Typed error hierarchy for precise error handling.
 *
 * - Each integration boundary (GitHub, Claude, Config) has its own error class
 * - Enables targeted catch blocks and meaningful error messages
 * - `handleError()` provides a unified exit point for unrecoverable failures
 * - In a serverless context, these map to HTTP status codes in API Gateway
 */

/**
 * Base application error — all custom errors extend this.
 */
export class AppError extends Error {
    constructor(message, { code = 'INTERNAL_ERROR', statusCode = 500, cause } = {}) {
        super(message, { cause });
        this.name = this.constructor.name;
        this.code = code;
        this.statusCode = statusCode;
    }
}

/**
 * Thrown when required configuration is missing or invalid.
 * Maps to 500 in API Gateway (misconfigured deployment).
 */
export class ConfigError extends AppError {
    constructor(message, options = {}) {
        super(message, { code: 'CONFIG_ERROR', statusCode: 500, ...options });
    }
}

/**
 * Thrown when GitHub API calls fail (auth, rate limit, not found, etc.).
 * Maps to 502 in API Gateway (upstream failure).
 */
export class GitHubApiError extends AppError {
    constructor(message, options = {}) {
        super(message, { code: 'GITHUB_API_ERROR', statusCode: 502, ...options });
    }
}

/**
 * Thrown when Claude API calls fail (auth, rate limit, content policy, etc.).
 * Maps to 502 in API Gateway (upstream failure).
 */
export class ClaudeApiError extends AppError {
    constructor(message, options = {}) {
        super(message, { code: 'CLAUDE_API_ERROR', statusCode: 502, ...options });
    }
}

/**
 * Thrown when input validation fails (bad repo format, invalid PR number, etc.).
 * Maps to 400 in API Gateway.
 */
export class ValidationError extends AppError {
    constructor(message, options = {}) {
        super(message, { code: 'VALIDATION_ERROR', statusCode: 400, ...options });
    }
}

/**
 * Global error handler — logs the error and exits the process.
 * In a Lambda context, this would return an error response instead of exiting.
 *
 * @param {Error} error
 * @param {import('winston').Logger} logger
 */
export function handleError(error, logger) {
    if (error instanceof AppError) {
        logger.error(`[${error.code}] ${error.message}`, {
            code: error.code,
            statusCode: error.statusCode,
            ...(error.cause && { cause: error.cause.message }),
        });
    } else {
        logger.error('Unexpected error', {
            message: error.message,
            stack: error.stack,
        });
    }

    // In CLI mode, exit with failure code. In Lambda, you'd return an error response.
    process.exit(1);
}
