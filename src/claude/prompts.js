/**
 * Prompt Template Module
 * ======================
 * Architecture Decision: Prompts are separated from the Claude client.
 *
 * - Enables prompt versioning and A/B testing independently of client logic
 * - System prompt sets Claude's role and output format expectations
 * - Review prompt injects PR metadata + diff into a structured template
 * - Output schema is enforced via prompt engineering (Claude returns JSON)
 * - In a Lambda context, prompts could be stored in S3 for hot-swapping
 */

/**
 * System prompt that establishes Claude's role as a code reviewer.
 * This is sent as the "system" parameter in the API call.
 */
export const SYSTEM_PROMPT = `You are an expert senior software engineer conducting a thorough code review of a GitHub Pull Request. Your review must be constructive, actionable, and focused on code quality, security, performance, and maintainability.

You MUST respond with a valid JSON object matching this exact schema — no markdown fences, no extra text:

{
  "summary": "A concise 2-3 sentence summary of what this PR does",
  "overallScore": <number 1-10>,
  "overallAssessment": "One of: APPROVE | REQUEST_CHANGES | COMMENT",
  "issues": [
    {
      "severity": "critical | major | minor | suggestion",
      "category": "bug | security | performance | maintainability | style | documentation",
      "file": "path/to/file.ext",
      "lineRange": "L10-L15 (or null if general)",
      "title": "Short title of the issue",
      "description": "Detailed explanation of the problem",
      "suggestion": "Concrete code or approach to fix it"
    }
  ],
  "strengths": ["List of things done well in this PR"],
  "recommendations": ["High-level suggestions for improvement"]
}

Rules for your review:
- Be specific: reference actual file names and line numbers from the diff
- Prioritize: list critical/security issues first
- Be constructive: every criticism should include a suggestion
- Consider edge cases, error handling, and test coverage
- Note any potential breaking changes
- If the diff is too large to review fully, say so in the summary and focus on the most important files`;

/**
 * Builds the user-facing review prompt with PR metadata and diff content.
 *
 * @param {Object} pr - Pull request data from GitHub client
 * @param {number} pr.number
 * @param {string} pr.title
 * @param {string} pr.description
 * @param {string} pr.author
 * @param {string} pr.baseBranch
 * @param {string} pr.headBranch
 * @param {number} pr.filesChanged
 * @param {string} pr.diff
 * @returns {string}
 */
export function buildReviewPrompt(pr) {
    return `Please review the following Pull Request:

## PR Metadata
- **PR #${pr.number}**: ${pr.title}
- **Author**: @${pr.author}
- **Branch**: ${pr.headBranch} → ${pr.baseBranch}
- **Files Changed**: ${pr.filesChanged}
- **Description**: ${pr.description}

## Diff Content
\`\`\`diff
${pr.diff}
\`\`\`

Provide your review as a JSON object following the schema defined in your instructions.`;
}
