#!/usr/bin/env node

/**
 * Main Controller — AI PR Reviewer Lab
 * =====================================
 * Architecture Decision: Orchestrator pattern with lazy loading.
 *
 * This is the single entry point that wires together all modules:
 *   1. Parse CLI arguments (runs FIRST so --help works without env vars)
 *   2. Dynamically import config (lazy — only after CLI is parsed)
 *   3. Fetch PR data from GitHub
 *   4. Send to Claude for review
 *   5. Validate and format the output
 *   6. Write results to disk
 *
 * IMPORTANT: Config and integration modules are loaded via dynamic import()
 * so that --help and --version work without requiring environment variables.
 * Static ES module imports are resolved before any code executes, so we must
 * use dynamic imports to control load order.
 *
 * ┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐
 * │   CLI    │───▶│  GitHub  │───▶│  Claude  │───▶│  Output  │
 * │  Parser  │    │  Client  │    │  Client  │    │ Formatter│
 * └──────────┘    └──────────┘    └──────────┘    └──────────┘
 */

import { parseCLIArgs } from './cli.js';

// Parse CLI first — Commander will call process.exit(0) for --help/--version
// before we ever reach the dynamic imports below
const args = parseCLIArgs();

async function main() {
    // Dynamic imports — only loaded after CLI args are successfully parsed
    // This ensures --help works without env vars being set
    const { config } = await import('./config/index.js');
    const { createGitHubClient } = await import('./github/client.js');
    const { createClaudeClient } = await import('./claude/client.js');
    const { validateReview } = await import('./schemas/review.js');
    const { writeReviewOutput } = await import('./output/formatter.js');
    const { handleError } = await import('./utils/errors.js');
    const { logger } = await import('./utils/logger.js');

    try {
        logger.info('🚀 AI PR Reviewer Lab — Starting review');
        logger.debug('CLI args parsed', { repo: args.repo, pr: args.pr, output: args.output });

        // ── Step 1: Initialize clients ───────────────────────────────────
        const github = createGitHubClient(config.github.token);
        const claude = createClaudeClient({
            apiKey: config.claude.apiKey,
            model: args.model || config.claude.model,
            maxTokens: config.claude.maxTokens,
        });

        // ── Step 2: Fetch PR data from GitHub ────────────────────────────
        const prData = await github.fetchPullRequest(args.repo, args.pr);

        // ── Step 3: Send to Claude for review ────────────────────────────
        const { review, usage } = await claude.reviewPullRequest(prData);

        // ── Step 4: Validate the structured response ─────────────────────
        const validation = validateReview(review);
        if (!validation.valid) {
            logger.warn('Review response has schema issues:', {
                errors: validation.errors,
            });
            // Continue anyway — partial results are still valuable
        }

        // ── Step 5: Write results to disk ────────────────────────────────
        const outputDir = args.output || config.app.outputDir;
        const { jsonPath, mdPath } = await writeReviewOutput({
            review,
            prMeta: prData,
            usage,
            outputDir,
        });

        // ── Done ─────────────────────────────────────────────────────────
        logger.info('✅ Review complete!');
        logger.info(`   📄 JSON: ${jsonPath}`);
        logger.info(`   📝 Markdown: ${mdPath}`);

        // Also print a brief summary to stdout for quick feedback
        console.log('\n' + '═'.repeat(60));
        console.log(`  PR #${prData.number}: ${prData.title}`);
        console.log(`  Score: ${review.overallScore}/10 — ${review.overallAssessment}`);
        console.log(`  Issues: ${review.issues?.length || 0}`);
        console.log(`  Cost: ${usage.totalCost}`);
        console.log('═'.repeat(60) + '\n');
    } catch (error) {
        handleError(error, logger);
    }
}

main();
