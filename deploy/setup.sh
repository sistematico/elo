#!/usr/bin/env bash
# Executar como root uma vez, a partir de um checkout confiável.
set -euo pipefail
cd "$(dirname "$0")"
: "${DEPLOY_USER:?Defina DEPLOY_USER}"
id "$DEPLOY_USER" >/dev/null
# Fora de /root e /home: o serviço usa ProtectHome e roda como o usuário elo.
/usr/local/bin/bun -e 'if (!Bun.semver.satisfies(Bun.version, ">=1.5.0")) { console.error("Atualize o Bun para 1.5 ou superior"); process.exit(1) }'
command -v certbot
nginx -t
if [[ -f /etc/systemd/system/elo.service ]] && ! grep -q "^Description=Elo$" /etc/systemd/system/elo.service; then echo "Serviço preexistente"; exit 1; fi
getent passwd elo >/dev/null || useradd --system --user-group --home-dir /var/lib/elo --shell /sbin/nologin elo
mkdir -p /var/www/elo.paxa.dev
install -d -o "$DEPLOY_USER" -m 755 /var/www/elo.paxa.dev/releases
install -m 644 elo.service /etc/systemd/system/elo.service
systemctl daemon-reload
systemctl enable elo.service
bash tls.sh
