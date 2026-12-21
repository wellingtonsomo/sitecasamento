#!/usr/bin/env bash
# Publica o site na VPS (host SSH "crm-vps").
#
# Os arquivos vão para /opt/sites/casamento/public e são servidos pelo contêiner
# "casamento-site" (caddy:2-alpine) na rede crm-oficina_default. O Caddy do CRM
# (repo crm_oficina, infra/prod/Caddyfile) repassa casamento.194-242-56-253.sslip.io
# para ele — atualizar o site NÃO exige mexer no Caddy do CRM.
#
# Uso (Git Bash): bash scripts/publicar-vps.sh
set -euo pipefail

HOST="${HOST:-crm-vps}"
DESTINO="/opt/sites/casamento/public"
cd "$(dirname "$0")/.."

echo "→ Enviando arquivos para $HOST:$DESTINO"
ssh "$HOST" "mkdir -p $DESTINO.novo && rm -rf $DESTINO.novo/*"
tar czf - index.html style.css script.js assets | ssh "$HOST" "tar xzf - -C $DESTINO.novo"

# troca atômica da pasta publicada
ssh "$HOST" "set -e
  mkdir -p $DESTINO
  rm -rf $DESTINO.antigo
  mv $DESTINO $DESTINO.antigo
  mv $DESTINO.novo $DESTINO
  rm -rf $DESTINO.antigo
  chmod -R a+rX $DESTINO

  if ! docker ps -a --format '{{.Names}}' | grep -qx casamento-site; then
    echo '→ Criando contêiner casamento-site'
    docker run -d --name casamento-site --restart unless-stopped \
      --network crm-oficina_default --network-alias casamento-site \
      --memory 64m \
      -v /opt/sites/casamento:/srv:ro \
      caddy:2-alpine caddy file-server --root /srv/public --listen :80
  else
    # o contêiner monta a pasta-mãe, então enxerga a nova pasta public sem reiniciar
    docker start casamento-site >/dev/null
  fi
"
echo "✓ Publicado: https://casamento.194-242-56-253.sslip.io"
