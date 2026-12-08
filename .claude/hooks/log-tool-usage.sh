#!/bin/bash
# PostToolUse hook (Edit|Write|MultiEdit): registra que archivo toco Claude y cuando.
# Conectado en .claude/settings.json. Log en .claude/logs/tool-usage.log (gitignored).

input=$(cat)
root="${CLAUDE_PROJECT_DIR:-.}"

tool=$(printf '%s' "$input" | sed -n 's/.*"tool_name": *"\([^"]*\)".*/\1/p' | head -n 1)
file=$(printf '%s' "$input" | sed -n 's/.*"file_path": *"\([^"]*\)".*/\1/p' | head -n 1)

mkdir -p "$root/.claude/logs"
echo "[$(date '+%Y-%m-%d %H:%M:%S')] ${tool:-tool} ${file}" >> "$root/.claude/logs/tool-usage.log"

exit 0
