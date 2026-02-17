/**
 * GitHub API Client
 * =================
 * Architecture Decision: Thin wrapper around Octokit.
 *
 * - Fetches PR metadata and diff content via GitHub REST API
 * - Accepts standard "owner/repo" + PR number format
 * - Returns a structured object with everything Claude needs for review
 * - Isolates all GitHub-specific logic so it can be swapped for
 *   an event-driven approach (GitHub webhooks → SQS → Lambda) later
 */

import { Octokit } from 'octokit';
import { GitHubApiError, ValidationError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

/**
 * Creates a configured GitHub client.
 *
 * @param {string} token - GitHub personal access token
 * @returns {{ fetchPullRequest: Function }}
 */
export function createGitHubClient(token) {
    const octokit = new Octokit({ auth: token });

    /**
     * Parses a repository string in "owner/repo" format.
     *
     * @param {string} repoString
     * @returns {{ owner: string, repo: string }}
     */
    function parseRepo(repoString) {
        const parts = repoString.split('/');
        if (parts.length !== 2 || !parts[0] || !parts[1]) {
            throw new ValidationError(
                `Invalid repository format: "${repoString}". Expected "owner/repo".`
            );
        }
        return { owner: parts[0], repo: parts[1] };
    }

    /**
     * Fetches a Pull Request's metadata and diff content.
     *
     * @param {string} repoString - Repository in "owner/repo" format
     * @param {number} prNumber   - Pull request number
     * @returns {Promise<{
     *   number: number,
     *   title: string,
     *   description: string,
     *   author: string,
     *   baseBranch: string,
     *   headBranch: string,
     *   filesChanged: number,
     *   diff: string
     * }>}
     */
    async function fetchPullRequest(repoString, prNumber) {
        const { owner, repo } = parseRepo(repoString);

        logger.info(`Fetching PR #${prNumber} from ${owner}/${repo}`);

        try {
            // Fetch PR metadata
            const { data: pr } = await octokit.rest.pulls.get({
                owner,
                repo,
                pull_number: prNumber,
            });

            // Fetch the diff using the diff media type
            const { data: diff } = await octokit.rest.pulls.get({
                owner,
                repo,
                pull_number: prNumber,
                mediaType: { format: 'diff' },
            });

            const result = {
                number: pr.number,
                title: pr.title,
                description: pr.body || '(no description)',
                author: pr.user.login,
                baseBranch: pr.base.ref,
                headBranch: pr.head.ref,
                filesChanged: pr.changed_files,
                additions: pr.additions,
                deletions: pr.deletions,
                diff: /** @type {string} */ (diff),
            };

            logger.info(
                `PR #${prNumber}: "${result.title}" by @${result.author} — ` +
                `${result.filesChanged} files, +${result.additions}/-${result.deletions}`
            );

            // Cost awareness: log diff size so users can estimate Claude token usage
            // Rule of thumb: ~4 chars per token. A 10K char diff ≈ 2,500 tokens.
            const estimatedTokens = Math.ceil(result.diff.length / 4);
            logger.debug(
                `Diff size: ${result.diff.length} chars (~${estimatedTokens} tokens)`
            );

            return result;
        } catch (error) {
            if (error.status === 404) {
                throw new GitHubApiError(
                    `PR #${prNumber} not found in ${owner}/${repo}. ` +
                    'Check the repo name and PR number.',
                    { cause: error }
                );
            }
            if (error.status === 401) {
                throw new GitHubApiError(
                    'GitHub authentication failed. Check your GITHUB_TOKEN.',
                    { cause: error }
                );
            }
            if (error.status === 403) {
                throw new GitHubApiError(
                    'GitHub API rate limit exceeded or insufficient permissions.',
                    { cause: error }
                );
            }
            throw new GitHubApiError(
                `Failed to fetch PR #${prNumber}: ${error.message}`,
                { cause: error }
            );
        }
    }

    return { fetchPullRequest, parseRepo };
}
