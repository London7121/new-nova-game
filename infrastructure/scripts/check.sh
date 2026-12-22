#!/usr/bin/env bash
# Runs the same checks as CI, locally.
set -euo pipefail
cd "$(dirname "$0")/../.."

pnpm install --frozen-lockfile
pnpm run format:check
pnpm run lint
pnpm run typecheck
pnpm run test
pnpm run build
