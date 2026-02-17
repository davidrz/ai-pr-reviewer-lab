# 🤖 AI Pull Request Reviewer Lab

A production-ready, local-first Node.js CLI that fetches GitHub Pull Request diffs and sends them to **Claude** for structured, AI-powered code review. Outputs results as **JSON** and **Markdown**.

Designed with clean separation of concerns for future migration to **AWS serverless infrastructure**.

---

## 📐 Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                        CLI Entry Point                              │
│                        (src/index.js)                               │
├─────────────┬──────────────┬──────────────┬────────────────────────┤
│  CLI Parser │  GitHub API  │  Claude API  │    Output Formatter    │
│  (cli.js)   │  (github/)   │  (claude/)   │    (output/)           │
├─────────────┴──────────────┴──────────────┴────────────────────────┤
│   Config (config/)  │  Logger (utils/)  │  Errors (utils/)         │
└─────────────────────┴───────────────────┴──────────────────────────┘
```

### Data Flow

```mermaid
sequenceDiagram
    participant User
    participant CLI
    participant GitHub
    participant Claude
    participant Output

    User->>CLI: ai-pr-review --repo owner/repo --pr 42
    CLI->>GitHub: Fetch PR metadata + diff
    GitHub-->>CLI: PR data (title, author, diff)
    CLI->>Claude: Send system prompt + PR diff
    Claude-->>CLI: Structured JSON review
    CLI->>Output: Validate schema & format
    Output-->>User: review.json + review.md
```

## 📂 Project Structure

```
ai-pr-reviewer-lab/
├── src/
│   ├── index.js              # Main controller (orchestrator)
│   ├── cli.js                # CLI argument parser (Commander)
│   ├── config/
│   │   └── index.js          # Environment config loader
│   ├── github/
│   │   └── client.js         # GitHub API integration (Octokit)
│   ├── claude/
│   │   ├── client.js         # Claude SDK wrapper (Anthropic)
│   │   └── prompts.js        # Prompt templates
│   ├── schemas/
│   │   └── review.js         # Review JSON schema & validator
│   ├── output/
│   │   └── formatter.js      # JSON → Markdown converter
│   └── utils/
│       ├── logger.js         # Structured logging (Winston)
│       └── errors.js         # Custom error classes
├── tests/
│   ├── github.client.test.js # GitHub client unit tests
│   └── formatter.test.js     # Output formatter unit tests
├── output/                   # Generated review files (gitignored)
├── .env.example              # Environment variable template
├── .gitignore
├── Dockerfile                # Containerized execution
├── package.json
└── README.md
```

## 🚀 Quick Start

### Prerequisites

- **Node.js 20+** — [Download](https://nodejs.org/)
- **GitHub Personal Access Token** — [Create one](https://github.com/settings/tokens) with `repo` scope
- **Anthropic API Key** — [Get one](https://console.anthropic.com/)

### Setup

```bash
# 1. Clone the repository
git clone https://github.com/your-org/ai-pr-reviewer-lab.git
cd ai-pr-reviewer-lab

# 2. Install dependencies
npm install

# 3. Configure environment
cp .env.example .env
# Edit .env with your GitHub token and Anthropic API key
```

### Run a Review

```bash
# Review a specific PR
node src/index.js --repo facebook/react --pr 28000

# With custom output directory
node src/index.js --repo owner/repo --pr 42 --output ./reviews

# Override the Claude model
node src/index.js --repo owner/repo --pr 42 --model claude-opus-4-20250514

# Show help
node src/index.js --help
```

### Run Tests

```bash
npm test
```

### Docker

```bash
# Build the image
docker build -t ai-pr-reviewer .

# Run a review
docker run --env-file .env ai-pr-reviewer --repo owner/repo --pr 42

# Mount output directory
docker run --env-file .env -v $(pwd)/output:/app/output ai-pr-reviewer --repo owner/repo --pr 42
```

## 🔐 Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `GITHUB_TOKEN` | ✅ | — | GitHub PAT with `repo` scope |
| `ANTHROPIC_API_KEY` | ✅ | — | Anthropic API key |
| `CLAUDE_MODEL` | ❌ | `claude-sonnet-4-20250514` | Claude model identifier |
| `CLAUDE_MAX_TOKENS` | ❌ | `4096` | Max response tokens |
| `LOG_LEVEL` | ❌ | `info` | `error` \| `warn` \| `info` \| `debug` |
| `OUTPUT_DIR` | ❌ | `./output` | Output directory for reviews |

## 📊 Output Format

### JSON Schema

The review output follows a structured schema:

```json
{
  "summary": "Concise summary of the PR",
  "overallScore": 7,
  "overallAssessment": "COMMENT",
  "issues": [
    {
      "severity": "critical | major | minor | suggestion",
      "category": "bug | security | performance | maintainability | style | documentation",
      "file": "path/to/file.ext",
      "lineRange": "L10-L15",
      "title": "Issue title",
      "description": "Detailed explanation",
      "suggestion": "How to fix it"
    }
  ],
  "strengths": ["Things done well"],
  "recommendations": ["High-level improvements"]
}
```

### Markdown Report

The CLI also generates a human-readable Markdown report with:
- PR header with metadata
- Overall score and assessment with emoji indicators
- Issues sorted by severity (🔴 critical → 🟠 major → 🟡 minor → 💡 suggestion)
- Strengths and recommendations
- Token usage and cost metadata

## 💰 Cost Awareness

| Model | Input (per 1M tokens) | Output (per 1M tokens) | Typical PR Review |
|---|---|---|---|
| Claude Sonnet | ~$3 | ~$15 | $0.01–$0.05 |
| Claude Opus | ~$15 | ~$75 | $0.05–$0.25 |

> **Tip:** Use Sonnet (default) for routine reviews. Switch to Opus for complex architectural PRs that benefit from deeper reasoning.

## 🏗️ Future: AWS Cloud Scaling Plan

This CLI is designed to migrate to AWS serverless infrastructure:

```mermaid
graph LR
    A[GitHub Webhook] -->|PR Event| B[API Gateway]
    B --> C[Lambda: Orchestrator]
    C --> D[Lambda: Fetch PR]
    C --> E[Lambda: Claude Review]
    C --> F[Lambda: Post Comment]
    D --> G[(DynamoDB)]
    E --> G
    F -->|PR Comment| H[GitHub API]
    I[SQS Dead Letter] -.->|Failed jobs| C
    J[CloudWatch] -.->|Monitoring| C
```

### Migration Path

| Component | Current (CLI) | Future (AWS) |
|---|---|---|
| Entry Point | `src/index.js` CLI | Lambda handler |
| Config | `.env` + dotenv | SSM Parameter Store / Secrets Manager |
| Trigger | Manual CLI run | GitHub webhook → API Gateway |
| PR Fetching | Octokit (same) | Octokit (same) |
| AI Review | Anthropic SDK (same) | Anthropic SDK (same) |
| Output | Local files | DynamoDB + GitHub PR comment |
| Logging | Winston → console | Winston → CloudWatch |
| Error Handling | Process exit | Lambda error response |
| Queue | N/A | SQS with DLQ for retries |

### Why This Architecture Scales

1. **Modules are framework-agnostic** — GitHub/Claude clients don't depend on CLI or Lambda
2. **Config is centralized** — swap dotenv for SSM with one module change
3. **Error classes map to HTTP codes** — ready for API Gateway responses
4. **Stateless design** — no shared mutable state between invocations

## 📝 License

MIT
