/**
 * Unit Tests: GitHub Client
 * =========================
 * Tests the GitHub client module with mocked Octokit responses.
 * Uses Vitest for ESM-native testing.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// We mock the entire 'octokit' module to avoid real API calls
vi.mock('octokit', () => {
    return {
        Octokit: vi.fn().mockImplementation(() => ({
            rest: {
                pulls: {
                    get: vi.fn(),
                },
            },
        })),
    };
});

// Mock the logger to suppress output during tests
vi.mock('../src/utils/logger.js', () => ({
    logger: {
        info: vi.fn(),
        debug: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
    },
}));

import { Octokit } from 'octokit';
import { createGitHubClient } from '../src/github/client.js';

describe('GitHub Client', () => {
    let client;
    let mockOctokit;

    beforeEach(() => {
        vi.clearAllMocks();
        client = createGitHubClient('fake-token');
        // Get the mock instance that was created
        mockOctokit = Octokit.mock.results[0].value;
    });

    describe('parseRepo', () => {
        it('should parse a valid "owner/repo" string', () => {
            const result = client.parseRepo('facebook/react');
            expect(result).toEqual({ owner: 'facebook', repo: 'react' });
        });

        it('should throw ValidationError for invalid format', () => {
            expect(() => client.parseRepo('invalid')).toThrow('Invalid repository format');
            expect(() => client.parseRepo('')).toThrow('Invalid repository format');
            expect(() => client.parseRepo('a/b/c')).toThrow('Invalid repository format');
        });
    });

    describe('fetchPullRequest', () => {
        const mockPRData = {
            number: 42,
            title: 'Add feature X',
            body: 'This PR adds feature X to the codebase',
            user: { login: 'dev-user' },
            base: { ref: 'main' },
            head: { ref: 'feature/x' },
            changed_files: 3,
            additions: 50,
            deletions: 10,
        };

        const mockDiff = `diff --git a/src/app.js b/src/app.js
index 1234567..abcdefg 100644
--- a/src/app.js
+++ b/src/app.js
@@ -1,3 +1,5 @@
+import { newFeature } from './feature.js';
+
 const app = {
   init() {
-    console.log('hello');
+    newFeature();
   }
 };`;

        it('should fetch and return structured PR data', async () => {
            // First call returns metadata, second returns diff
            mockOctokit.rest.pulls.get
                .mockResolvedValueOnce({ data: mockPRData })
                .mockResolvedValueOnce({ data: mockDiff });

            const result = await client.fetchPullRequest('facebook/react', 42);

            expect(result).toEqual({
                number: 42,
                title: 'Add feature X',
                description: 'This PR adds feature X to the codebase',
                author: 'dev-user',
                baseBranch: 'main',
                headBranch: 'feature/x',
                filesChanged: 3,
                additions: 50,
                deletions: 10,
                diff: mockDiff,
            });

            // Verify Octokit was called with correct params
            expect(mockOctokit.rest.pulls.get).toHaveBeenCalledWith({
                owner: 'facebook',
                repo: 'react',
                pull_number: 42,
            });
        });

        it('should handle PR with no description', async () => {
            mockOctokit.rest.pulls.get
                .mockResolvedValueOnce({
                    data: { ...mockPRData, body: null },
                })
                .mockResolvedValueOnce({ data: mockDiff });

            const result = await client.fetchPullRequest('facebook/react', 42);
            expect(result.description).toBe('(no description)');
        });

        it('should throw GitHubApiError for 404', async () => {
            const error = new Error('Not Found');
            error.status = 404;
            mockOctokit.rest.pulls.get.mockRejectedValueOnce(error);

            await expect(
                client.fetchPullRequest('facebook/react', 99999)
            ).rejects.toThrow('not found');
        });

        it('should throw GitHubApiError for 401', async () => {
            const error = new Error('Unauthorized');
            error.status = 401;
            mockOctokit.rest.pulls.get.mockRejectedValueOnce(error);

            await expect(
                client.fetchPullRequest('facebook/react', 42)
            ).rejects.toThrow('authentication failed');
        });
    });
});
