#!/usr/bin/env bash
# Executar como root uma vez, a partir de um checkout confiável.
# O serviço roda com o usuário de deploy e o Bun instalado na pasta dele.
set -euo pipefail
cd "$(dirname "$0")"
: "${DEPLOY_USER:?Defina DEPLOY_USER}"
[[ "$DEPLOY_USER" =~ ^[a-z_][a-z0-9_-]*$ && $(id -u "$DEPLOY_USER") != 0 ]]
unit=/etc/systemd/system/elo.service
group=$(id -gn "$DEPLOY_USER")
home=$(getent passwd "$DEPLOY_USER" | cut -d: -f6)
bun=${BUN:-$home/.bun/bin/bun}
[[ "$bun" =~ ^/[A-Za-z0-9._/-]+$ && -x "$bun" ]] || { echo "Bun não encontrado em $bun. Instale-o com o usuário $DEPLOY_USER." >&2; exit 1; }
if [[ -f $unit ]] && ! grep -q "^Description=Elo$" "$unit"; then echo "Serviço preexistente"; exit 1; fi

# Confere o Bun nas mesmas condições do serviço, antes de alterar qualquer coisa.
systemd-run --quiet --wait --pipe -p User="$DEPLOY_USER" -p Group="$group" \
  -p NoNewPrivileges=yes -p ProtectHome=read-only -p ProtectSystem=strict \
  "$bun" -e 'console.log("Bun " + Bun.version); if (!Bun.semver.satisfies(Bun.version, ">=1.5.0")) { console.error("Atualize o Bun para 1.5 ou superior"); process.exit(1) }' \
  || { echo "O serviço não consegue usar $bun." >&2; exit 1; }

command -v certbot
nginx -t
bash tls.sh

# Na troca do Node.js para o Bun, guarda o banco e o serviço anteriores.
if [[ -f $unit ]] && grep -q '^ExecStart=/usr/bin/node ' "$unit"; then
  backup=$(mktemp -d "/root/elo-antes-do-bun.XXXXXX")
  cp -p "$unit" "$backup/elo.service"
  trap 'systemctl start elo.service' EXIT
  systemctl stop elo.service
  cp -a /var/lib/elo "$backup/dados"
  systemctl start elo.service
  trap - EXIT
  echo "Cópia do banco e do serviço anteriores em $backup"
fi

mkdir -p /var/www/elo.paxa.dev
install -d -o "$DEPLOY_USER" -m 755 /var/www/elo.paxa.dev/releases
tmp=$(mktemp)
sed "s|@USER@|$DEPLOY_USER|; s|@GROUP@|$group|; s|@BUN@|$bun|" elo.service > "$tmp"
install -m 644 "$tmp" "$unit"
rm -f "$tmp"
systemctl daemon-reload
systemctl enable elo.service
