#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
domain=elo.paxa.dev
live=/etc/letsencrypt/live
legacy=/etc/nginx/conf.d/elo.paxa.dev.conf
conf=/etc/nginx/sites.d/70-elo.paxa.dev.conf

# A saída completa pode conter configurações privadas de outros sites.
active=$(nginx -T | sed -n 's/^# configuration file \(.*\):$/\1/p')
if ! grep -q '^/etc/nginx/sites.d/' <<< "$active"; then
  if grep -q '^/etc/nginx/conf.d/' <<< "$active"; then
    conf=$legacy
  else
    echo 'Não encontrei sites.d ou conf.d ativos no Nginx.' >&2
    exit 1
  fi
fi
for path in "$legacy" "$conf"; do
  if [[ -L $path ]] || { [[ -e $path ]] && ! grep -qx '# Elo managed' "$path"; }; then
    echo "Configuração de terceiros preservada em $path." >&2
    exit 1
  fi
done

find_certificate(){
  local dir
  for dir in "$live/$domain" "$live/paxa.dev" "$live"/*; do
    [[ -s $dir/fullchain.pem && -s $dir/privkey.pem ]] || continue
    [[ ${dir##*/} =~ ^[a-zA-Z0-9._-]+$ ]] || continue
    if openssl verify -purpose sslserver -verify_hostname "$domain" \
        -untrusted "$dir/fullchain.pem" "$dir/fullchain.pem" >/dev/null 2>&1; then
      printf '%s\n' "$dir"
      return 0
    fi
  done
  return 1
}
if ! cert=$(find_certificate); then
  echo "Nenhum certificado válido cobre $domain. Usando a configuração local do Certbot."
  # Mesmo autenticador do alias mkcert, sem depender do shell interativo.
  [[ -r /etc/cloudflare.ini ]] || { echo 'Credenciais da Cloudflare indisponíveis na VPS.' >&2; exit 1; }
  certbot certonly --dns-cloudflare --dns-cloudflare-credentials /etc/cloudflare.ini \
    --non-interactive -d "$domain"
  cert=$(find_certificate) || { echo "Certificado não validado para $domain." >&2; exit 1; }
fi
echo "Certificado selecionado: $cert"

backup=$(mktemp -d)
trap 'rm -rf -- "$backup"' EXIT
if [[ -f $conf ]]; then cp -p "$conf" "$backup/current"; fi
if [[ $legacy != "$conf" && -f $legacy ]]; then mv "$legacy" "$backup/legacy"; fi
restore(){
  if [[ -f $backup/current ]]; then cp -p "$backup/current" "$conf"; else rm -f "$conf"; fi
  if [[ -f $backup/legacy ]]; then mv "$backup/legacy" "$legacy"; fi
}
trap restore ERR
sed "s|@CERT_DIR@|$cert|g" elo.conf > "$backup/new"
install -m 644 "$backup/new" "$conf"
nginx -t
nginx -T | grep -Fx "# configuration file $conf:"
systemctl reload nginx
trap - ERR
