# ─────────────────────────────────────────────────────────────────────
# Dockerfile — AI PR Reviewer Lab
# ─────────────────────────────────────────────────────────────────────
# Architecture Decision: Multi-stage build for minimal image size.
#
# - Stage 1 (builder): Installs all dependencies including devDependencies
# - Stage 2 (runtime): Copies only production dependencies
# - Runs as non-root user for security
# - Designed to be deployed as an ECS task or Lambda container image
# ─────────────────────────────────────────────────────────────────────

# ── Stage 1: Build ──────────────────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files first for better Docker layer caching
COPY package.json package-lock.json* ./

# Install all dependencies (including devDependencies for potential build steps)
RUN npm ci --ignore-scripts

# Copy source code
COPY . .

# ── Stage 2: Production Runtime ─────────────────────────────────────
FROM node:20-alpine AS runtime

WORKDIR /app

# Create non-root user for security
RUN addgroup -S reviewer && adduser -S reviewer -G reviewer

# Copy package files and install production-only dependencies
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

# Copy source code from builder (skipping devDependencies, tests, etc.)
COPY --from=builder /app/src ./src

# Create output directory with correct permissions
RUN mkdir -p /app/output && chown -R reviewer:reviewer /app

# Switch to non-root user
USER reviewer

# Environment variables (override at runtime via --env or .env file)
ENV NODE_ENV=production
ENV LOG_LEVEL=info
ENV OUTPUT_DIR=/app/output

# The CLI accepts arguments via CMD override
# Example: docker run <image> --repo owner/repo --pr 42
ENTRYPOINT ["node", "src/index.js"]
CMD ["--help"]
