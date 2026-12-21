#!/bin/zsh
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
SKILL_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
RUNTIME_CLI="$SKILL_DIR/runtime/cli/qimen.js"

exec node "$RUNTIME_CLI" "$@"
