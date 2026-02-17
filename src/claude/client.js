/**
 * Claude API Client
 * =================
 * Architecture Decision: Thin wrapper around the Anthropic SDK.
 *
 * - Sends the PR diff + prompt to Claude and parses the structured JSON response
 * - Tracks token usage and estimates cost for transparency
 * - Isolates all Anthropic-specific logic for easy replacement or mocking
 * - In a serverless context, this module stays the same — only the
 *   invocation context changes (CLI → Lambda handler)
 *
 * Cost Awareness:
 * ───────────────
 * Claude pricing (as of late 2025):
 *   Sonnet: ~$3 / 1M input tokens, ~$15 / 1M output tokens
 *   Opus:   ~$15 / 1M input tokens, ~$75 / 1M output tokens
 *
 * A typical PR diff (500 lines) ≈ 2,000-5,000 input tokens.
 * A structured review response ≈ 500-2,000 output tokens.
 * Estimated cost per review: $0.01-$0.05 (Sonnet), $0.05-$0.25 (Opus)
 */

import Anthropic from '@anthropic-ai/sdk';
import { ClaudeApiError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { SYSTEM_PROMPT, buildReviewPrompt } from './prompts.js';

/**
 * Pricing per 1M tokens (USD) — update when Anthropic changes pricing.
 */
const PRICING = {
    'claude-sonnet-4-20250514': { input: 3.0, output: 15.0 },
    'claude-opus-4-20250514': { input: 15.0, output: 75.0 },
};

/**
 * Creates a configured Claude client.
 *
 * @param {Object} options
 * @param {string} options.apiKey    - Anthropic API key
 * @param {string} options.model     - Model identifier
 * @param {number} options.maxTokens - Max tokens for response
 * @returns {{ reviewPullRequest: Function }}
 */
export function createClaudeClient({ apiKey, model, maxTokens }) {
    const client = new Anthropic({ apiKey });

    /**
     * Estimates the USD cost of a Claude API call.
     *
     * @param {number} inputTokens
     * @param {number} outputTokens
     * @returns {{ inputCost: string, outputCost: string, totalCost: string }}
     */
    function estimateCost(inputTokens, outputTokens) {
        const pricing = PRICING[model] || PRICING['claude-sonnet-4-20250514'];
        const inputCost = (inputTokens / 1_000_000) * pricing.input;
        const outputCost = (outputTokens / 1_000_000) * pricing.output;
        return {
            inputCost: `$${inputCost.toFixed(4)}`,
            outputCost: `$${outputCost.toFixed(4)}`,
            totalCost: `$${(inputCost + outputCost).toFixed(4)}`,
        };
    }

    /**
     * Sends a PR to Claude for review and returns structured feedback.
     *
     * @param {Object} prData - Pull request data from GitHub client
     * @returns {Promise<{ review: Object, usage: Object }>}
     */
    async function reviewPullRequest(prData) {
        const userPrompt = buildReviewPrompt(prData);

        logger.info(`Sending PR #${prData.number} to ${model} for review...`);
        logger.debug(`Prompt length: ${userPrompt.length} chars`);

        try {
            const response = await client.messages.create({
                model,
                max_tokens: maxTokens,
                system: SYSTEM_PROMPT,
                messages: [
                    {
                        role: 'user',
                        content: userPrompt,
                    },
                ],
            });

            // Extract text content from the response
            const textBlock = response.content.find((block) => block.type === 'text');
            if (!textBlock) {
                throw new ClaudeApiError('Claude returned no text content in response.');
            }

            // Parse the JSON response — Claude should return valid JSON per our prompt
            let review;
            try {
                review = JSON.parse(textBlock.text);
            } catch (parseError) {
                logger.warn('Claude response was not valid JSON, attempting extraction...');
                // Try to extract JSON from markdown code fences if Claude wrapped it
                const jsonMatch = textBlock.text.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
                if (jsonMatch) {
                    review = JSON.parse(jsonMatch[1]);
                } else {
                    throw new ClaudeApiError(
                        'Failed to parse Claude response as JSON. Raw response logged.',
                        { cause: parseError }
                    );
                }
            }

            // Token usage tracking
            const usage = {
                inputTokens: response.usage.input_tokens,
                outputTokens: response.usage.output_tokens,
                ...estimateCost(response.usage.input_tokens, response.usage.output_tokens),
                model,
                stopReason: response.stop_reason,
            };

            logger.info(
                `Review complete — ${usage.inputTokens} input + ${usage.outputTokens} output tokens ` +
                `(${usage.totalCost})`
            );

            return { review, usage };
        } catch (error) {
            if (error instanceof ClaudeApiError) throw error;

            if (error.status === 401) {
                throw new ClaudeApiError(
                    'Anthropic authentication failed. Check your ANTHROPIC_API_KEY.',
                    { cause: error }
                );
            }
            if (error.status === 429) {
                throw new ClaudeApiError(
                    'Anthropic rate limit exceeded. Wait and retry, or upgrade your plan.',
                    { cause: error }
                );
            }
            throw new ClaudeApiError(
                `Claude API call failed: ${error.message}`,
                { cause: error }
            );
        }
    }

    return { reviewPullRequest, estimateCost };
}
