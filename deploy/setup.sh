#!/usr/bin/env bash
# Executar como root uma vez, a partir de um checkout confiável.
set -euo pipefail
cd "$(dirname "$0")"
contact=(--register-unsafely-without-email)
if [[ -n "${ACME_EMAIL:-}" ]]; then contact=(--email "$ACME_EMAIL"); fi
: "${DEPLOY_USER:?Defina DEPLOY_USER}"
id "$DEPLOY_USER" >/dev/null
/usr/bin/node -e 'if (+process.versions.node.split(".")[0]<24) process.exit(1)'
command -v certbot
nginx -t
if [[ -f /etc/systemd/system/elo.service ]] && ! grep -q "^Description=Elo$" /etc/systemd/system/elo.service; then echo "Serviço preexistente"; exit 1; fi
if [[ -e /etc/nginx/conf.d/elo.paxa.dev.conf ]] && ! grep -q '^# Elo managed' /etc/nginx/conf.d/elo.paxa.dev.conf; then
  echo 'Configuração Nginx preexistente. Confira antes de instalar.' >&2
  exit 1
fi
getent passwd elo >/dev/null || useradd --system --user-group --home-dir /var/lib/elo --shell /sbin/nologin elo
mkdir -p /var/www/elo.paxa.dev
install -d -m 755 /var/www/elo-acme
install -d -o "$DEPLOY_USER" -m 755 /var/www/elo.paxa.dev/releases
install -m 644 elo.service /etc/systemd/system/elo.service
systemctl daemon-reload
systemctl enable elo.service
conf=/etc/nginx/conf.d/elo.paxa.dev.conf
if [[ ! -f /etc/letsencrypt/live/elo.paxa.dev/fullchain.pem ]]; then
  sed -n '1,/^}/p' elo.conf > "$conf"
  nginx -t && systemctl reload nginx || exit 1
  certbot certonly --non-interactive --agree-tos "${contact[@]}" --webroot -w /var/www/elo-acme -d elo.paxa.dev
fi
install -m 644 elo.conf "$conf"
nginx -t
systemctl reload nginx
install -d /etc/letsencrypt/renewal-hooks/deploy
printf '%s\n' '#!/bin/sh' 'nginx -t && systemctl reload nginx' > /etc/letsencrypt/renewal-hooks/deploy/elo-nginx
chmod 755 /etc/letsencrypt/renewal-hooks/deploy/elo-nginx
