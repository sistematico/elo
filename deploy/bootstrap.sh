#!/usr/bin/env bash
# Execute no computador com acesso SSH root a psique.
set -euo pipefail
cd "$(dirname "$0")/.."
user=${1:-}
if [[ -z "$user" ]]; then
  read -r -p 'Nome do usuário SSH_USER usado pelo GitHub Actions na VPS: ' user
fi
[[ "$user" =~ ^[a-z_][a-z0-9_-]*$ && "$user" != root ]] || exit 1
sha=$(git rev-parse HEAD)
ssh_cmd=(ssh -F "$HOME/.ssh/config" -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=10 root@psique)
"${ssh_cmd[@]}" "test \"\$(id -u)\" = 0 && id '$user' >/dev/null"
# Compila o commit atual em uma cópia limpa. A VPS recebe a interface pronta.
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
git archive --format=tar HEAD | tar xf - -C "$work"
bash "$work/deploy/package.sh" "$work/release.tar.gz"
tar czf - -C "$work" deploy release.tar.gz | "${ssh_cmd[@]}" "bash -c '
  set -euo pipefail
  work=\$(mktemp -d)
  trap \"rm -rf -- \\\"\$work\\\"\" EXIT
  cd \"\$work\"
  tar xzf - --no-same-owner
  export DEPLOY_USER=$user
  bash deploy/setup.sh
  bash deploy/install-sudoers.sh $user
  runuser -u $user -- bash -c \"\$(cat deploy/activate.sh)\" -- $sha /var/www/elo.paxa.dev < release.tar.gz
'"
curl -fsS https://elo.paxa.dev/health | grep -F "$sha"
