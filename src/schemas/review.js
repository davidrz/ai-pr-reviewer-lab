/**
 * Review Schema
 * =============
 * Architecture Decision: Schema-first design for structured output.
 *
 * - Defines the expected shape of Claude's review response
 * - Validates responses to catch malformed output early
 * - This schema serves as the contract between the Claude prompt and
 *   downstream consumers (CLI output, future API responses, DynamoDB storage)
 * - Validation is lightweight (no external schema library) to keep deps minimal
 */

/**
 * Valid severity levels for review issues.
 */
export const SEVERITY_LEVELS = ['critical', 'major', 'minor', 'suggestion'];

/**
 * Valid categories for review issues.
 */
export const ISSUE_CATEGORIES = [
    'bug',
    'security',
    'performance',
    'maintainability',
    'style',
    'documentation',
];

/**
 * Valid overall assessments.
 */
export const ASSESSMENTS = ['APPROVE', 'REQUEST_CHANGES', 'COMMENT'];

/**
 * Validates a review object against the expected schema.
 * Returns an object with `valid` boolean and `errors` array.
 *
 * @param {Object} review
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validateReview(review) {
    const errors = [];

    if (!review || typeof review !== 'object') {
        return { valid: false, errors: ['Review must be a non-null object'] };
    }

    // Required string fields
    if (typeof review.summary !== 'string' || !review.summary) {
        errors.push('Missing or invalid "summary" (expected non-empty string)');
    }

    // overallScore must be 1-10
    if (
        typeof review.overallScore !== 'number' ||
        review.overallScore < 1 ||
        review.overallScore > 10
    ) {
        errors.push('Missing or invalid "overallScore" (expected number 1-10)');
    }

    // overallAssessment must be one of the valid values
    if (!ASSESSMENTS.includes(review.overallAssessment)) {
        errors.push(
            `Invalid "overallAssessment": "${review.overallAssessment}". ` +
            `Expected one of: ${ASSESSMENTS.join(', ')}`
        );
    }

    // issues must be an array
    if (!Array.isArray(review.issues)) {
        errors.push('Missing or invalid "issues" (expected array)');
    } else {
        review.issues.forEach((issue, i) => {
            if (!SEVERITY_LEVELS.includes(issue.severity)) {
                errors.push(`issues[${i}].severity is invalid: "${issue.severity}"`);
            }
            if (!ISSUE_CATEGORIES.includes(issue.category)) {
                errors.push(`issues[${i}].category is invalid: "${issue.category}"`);
            }
            if (typeof issue.title !== 'string' || !issue.title) {
                errors.push(`issues[${i}].title is missing or empty`);
            }
            if (typeof issue.description !== 'string' || !issue.description) {
                errors.push(`issues[${i}].description is missing or empty`);
            }
        });
    }

    // strengths and recommendations should be arrays
    if (!Array.isArray(review.strengths)) {
        errors.push('Missing or invalid "strengths" (expected array)');
    }
    if (!Array.isArray(review.recommendations)) {
        errors.push('Missing or invalid "recommendations" (expected array)');
    }

    return { valid: errors.length === 0, errors };
}

/**
 * JSON Schema representation (for documentation / future OpenAPI spec).
 * This is the schema that Claude is prompted to produce.
 */
export const REVIEW_JSON_SCHEMA = {
    type: 'object',
    required: [
        'summary',
        'overallScore',
        'overallAssessment',
        'issues',
        'strengths',
        'recommendations',
    ],
    properties: {
        summary: { type: 'string', description: 'Concise summary of the PR' },
        overallScore: {
            type: 'number',
            minimum: 1,
            maximum: 10,
            description: 'Quality score from 1-10',
        },
        overallAssessment: {
            type: 'string',
            enum: ASSESSMENTS,
            description: 'Recommended action',
        },
        issues: {
            type: 'array',
            items: {
                type: 'object',
                required: ['severity', 'category', 'title', 'description'],
                properties: {
                    severity: { type: 'string', enum: SEVERITY_LEVELS },
                    category: { type: 'string', enum: ISSUE_CATEGORIES },
                    file: { type: 'string' },
                    lineRange: { type: 'string', nullable: true },
                    title: { type: 'string' },
                    description: { type: 'string' },
                    suggestion: { type: 'string' },
                },
            },
        },
        strengths: { type: 'array', items: { type: 'string' } },
        recommendations: { type: 'array', items: { type: 'string' } },
    },
};
