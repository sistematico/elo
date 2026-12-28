#!/usr/bin/env bash
# Gera o pacote de publicação: servidor, migrações, interface compilada e dependências de produção.
# Use em uma cópia limpa do repositório, pois substitui node_modules.
set -euo pipefail
output=$(realpath -m "${1:?Informe o arquivo de saída}")
cd "$(dirname "$0")/.."
bun install --frozen-lockfile --ignore-scripts
bun run build
rm -rf node_modules
bun install --production --frozen-lockfile --ignore-scripts
tar czf "$output" package.json bun.lock server shared drizzle dist node_modules
