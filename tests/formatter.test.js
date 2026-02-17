/**
 * Unit Tests: Output Formatter
 * ============================
 * Tests the Markdown formatting and output structure.
 * Uses Vitest for ESM-native testing.
 */

import { describe, it, expect } from 'vitest';
import { formatReviewAsMarkdown } from '../src/output/formatter.js';

const sampleReview = {
    summary: 'This PR adds a user authentication module with JWT support.',
    overallScore: 7,
    overallAssessment: 'COMMENT',
    issues: [
        {
            severity: 'critical',
            category: 'security',
            file: 'src/auth/jwt.js',
            lineRange: 'L15-L20',
            title: 'Hardcoded JWT secret',
            description: 'The JWT secret is hardcoded in the source file.',
            suggestion: 'Move the secret to environment variables.',
        },
        {
            severity: 'minor',
            category: 'style',
            file: 'src/auth/middleware.js',
            lineRange: 'L8',
            title: 'Unused import',
            description: 'The crypto import is not used anywhere in this file.',
            suggestion: 'Remove the unused import.',
        },
        {
            severity: 'suggestion',
            category: 'documentation',
            file: 'src/auth/jwt.js',
            lineRange: null,
            title: 'Missing JSDoc comments',
            description: 'Public functions lack documentation.',
            suggestion: 'Add JSDoc comments to exported functions.',
        },
    ],
    strengths: [
        'Clean separation of authentication logic',
        'Good error handling patterns',
    ],
    recommendations: [
        'Add unit tests for the auth middleware',
        'Consider rate limiting for login endpoints',
    ],
};

const samplePRMeta = {
    number: 42,
    title: 'Add JWT authentication',
    author: 'dev-user',
    baseBranch: 'main',
    headBranch: 'feature/auth',
};

const sampleUsage = {
    model: 'claude-sonnet-4-20250514',
    inputTokens: 3500,
    outputTokens: 800,
    totalCost: '$0.0225',
};

describe('Output Formatter', () => {
    describe('formatReviewAsMarkdown', () => {
        let markdown;

        // Generate once, test multiple aspects
        markdown = formatReviewAsMarkdown(sampleReview, samplePRMeta, sampleUsage);

        it('should include the PR header', () => {
            const md = formatReviewAsMarkdown(sampleReview, samplePRMeta, sampleUsage);
            expect(md).toContain('# AI Code Review: PR #42');
            expect(md).toContain('Add JWT authentication');
            expect(md).toContain('@dev-user');
        });

        it('should include overall assessment with correct emoji', () => {
            const md = formatReviewAsMarkdown(sampleReview, samplePRMeta, sampleUsage);
            expect(md).toContain('💬 Overall Assessment: **COMMENT**');
            expect(md).toContain('**Score:** 7/10');
        });

        it('should include all issues with severity emojis', () => {
            const md = formatReviewAsMarkdown(sampleReview, samplePRMeta, sampleUsage);
            expect(md).toContain('🔴'); // critical
            expect(md).toContain('🟡'); // minor
            expect(md).toContain('💡'); // suggestion
            expect(md).toContain('Hardcoded JWT secret');
            expect(md).toContain('Unused import');
        });

        it('should sort issues by severity (critical first)', () => {
            const md = formatReviewAsMarkdown(sampleReview, samplePRMeta, sampleUsage);
            const criticalIndex = md.indexOf('Hardcoded JWT secret');
            const minorIndex = md.indexOf('Unused import');
            const suggestionIndex = md.indexOf('Missing JSDoc');
            expect(criticalIndex).toBeLessThan(minorIndex);
            expect(minorIndex).toBeLessThan(suggestionIndex);
        });

        it('should include strengths and recommendations', () => {
            const md = formatReviewAsMarkdown(sampleReview, samplePRMeta, sampleUsage);
            expect(md).toContain('Clean separation of authentication logic');
            expect(md).toContain('Add unit tests for the auth middleware');
        });

        it('should include usage metadata in details block', () => {
            const md = formatReviewAsMarkdown(sampleReview, samplePRMeta, sampleUsage);
            expect(md).toContain('<details>');
            expect(md).toContain('claude-sonnet-4-20250514');
            expect(md).toContain('$0.0225');
        });

        it('should handle a review with no issues', () => {
            const cleanReview = { ...sampleReview, issues: [] };
            const md = formatReviewAsMarkdown(cleanReview, samplePRMeta, sampleUsage);
            expect(md).toContain('No Issues Found');
            expect(md).not.toContain('🔴');
        });

        it('should handle APPROVE assessment', () => {
            const approved = { ...sampleReview, overallAssessment: 'APPROVE' };
            const md = formatReviewAsMarkdown(approved, samplePRMeta, sampleUsage);
            expect(md).toContain('✅ Overall Assessment: **APPROVE**');
        });
    });
});
