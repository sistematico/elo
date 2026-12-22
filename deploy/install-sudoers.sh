#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
user=${1:?Informe o usuário de deploy}
[[ $EUID == 0 && "$user" =~ ^[a-z_][a-z0-9_-]*$ && $(id -u "$user") != 0 ]]
id "$user" >/dev/null
target=/etc/sudoers.d/elo
visudo -c
if [[ -L "$target" ]] || { [[ -e "$target" ]] && ! grep -q '^# Elo -' "$target"; }; then
  echo "Arquivo preexistente em $target. Confira antes de prosseguir." >&2
  exit 1
fi
tmp=$(mktemp /etc/sudoers.d/.elo.XXXXXXXX)
trap 'rm -f "$tmp" "$tmp.previous"' EXIT
sed "s/^elo_deploy /$user /" elo.sudoers.example > "$tmp"
chown root:root "$tmp"
chmod 0440 "$tmp"
visudo -cf "$tmp"
if [[ -f $target ]]; then cp -p "$target" "$tmp.previous"; fi
mv -T "$tmp" "$target"
if ! visudo -c || ! runuser -u "$user" -- sudo -n -l /usr/bin/systemctl restart elo.service; then
  if [[ -f "$tmp.previous" ]]; then mv -T "$tmp.previous" "$target"; else rm -f "$target"; fi
  echo 'Regra revertida. Verifique a inclusão de /etc/sudoers.d.' >&2
  exit 1
fi
