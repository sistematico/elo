#!/usr/bin/env bash
set -euo pipefail
IFS= read -r password
cd "$2/releases"
sha=$1
[[ "$sha" =~ ^[0-9a-f]{40}$ ]]
exec 9>.lock
flock -n 9
stage=$(mktemp -d "$sha.XXXXXX")
tar -xzf - --no-same-owner -C "$stage"
echo "RELEASE=$sha" > "$stage/release.env"
chmod -R u=rwX,go=rX "$stage"
previous=$(readlink current || true)
switch_release(){
  ln -sfn "$1" .next || return 1
  mv -Tf .next current || return 1
  printf "%s\n" "$password" | sudo -S -p "" /usr/bin/systemctl restart elo.service
}
if ! switch_release "$stage"; then
  if [[ -n "$previous" ]]; then switch_release "$previous"; fi
  exit 1
fi
for attempt in {1..15}; do
  if curl -fsS --max-time 3 https://elo.paxa.dev/health | grep -Fq "$sha"; then
    echo "Elo $sha OK"
    exit 0
  fi
  sleep 2
done
if [[ -n "$previous" ]]; then switch_release "$previous"; fi
exit 1
