/**
 * CLI Argument Parser
 * ===================
 * Architecture Decision: Commander.js for CLI parsing.
 *
 * - Provides a clean `--repo` / `--pr` / `--output` interface
 * - Generates `--help` automatically
 * - Validates required arguments before passing to the controller
 * - In a serverless context, these options would come from the Lambda event
 *   (API Gateway query params, SQS message body, etc.)
 */

import { Command } from 'commander';
import { ValidationError } from './utils/errors.js';

/**
 * Creates and configures the CLI program.
 * Returns parsed options for use by the main controller.
 *
 * @returns {{ repo: string, pr: number, output: string }}
 */
export function parseCLIArgs() {
    const program = new Command();

    program
        .name('ai-pr-review')
        .description(
            '🤖 AI-powered Pull Request reviewer — uses Claude to provide structured code review feedback'
        )
        .version('1.0.0')
        .requiredOption(
            '-r, --repo <owner/repo>',
            'GitHub repository in owner/repo format (e.g., facebook/react)'
        )
        .requiredOption(
            '-p, --pr <number>',
            'Pull request number to review'
        )
        .option(
            '-o, --output <directory>',
            'Output directory for review files',
            './output'
        )
        .option(
            '-m, --model <model>',
            'Claude model to use (overrides CLAUDE_MODEL env var)'
        )
        .parse(process.argv);

    const opts = program.opts();

    // Validate PR number is a positive integer
    const prNumber = parseInt(opts.pr, 10);
    if (Number.isNaN(prNumber) || prNumber < 1) {
        throw new ValidationError(
            `Invalid PR number: "${opts.pr}". Must be a positive integer.`
        );
    }

    return {
        repo: opts.repo,
        pr: prNumber,
        output: opts.output,
        model: opts.model || undefined,
    };
}
