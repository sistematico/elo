# Enviado pelo workflow e executado na VPS com o usuário de deploy, antes de publicar.
fail() { echo "$1" >&2; exit 1; }
unit=/etc/systemd/system/elo.service
test -w /var/www/elo.paxa.dev/releases || fail 'Sem permissão de escrita em /var/www/elo.paxa.dev/releases.'
bun=$(sed -n 's|^ExecStart=\(/.*/bun\) server/index\.ts$|\1|p' "$unit")
test -n "$bun" || fail 'O serviço elo ainda não usa o Bun.'
test -x "$bun" || fail "Bun não encontrado em $bun."
sudo -n -l /usr/bin/systemctl restart elo.service >/dev/null || fail 'Falta a regra do sudo para reiniciar o Elo.'
