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

# cópia de trabalho: o index.html publicado pede script.js/style.css com ?v=<commit>,
# para o navegador nunca misturar uma versão nova com um arquivo antigo guardado
VERSAO="$(git rev-parse --short HEAD 2>/dev/null || date +%s)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
cp -r index.html style.css script.js assets "$TMP"/
sed -i "s|src=\"script.js\"|src=\"script.js?v=$VERSAO\"|; s|href=\"style.css\"|href=\"style.css?v=$VERSAO\"|" "$TMP/index.html"

echo "→ Enviando arquivos para $HOST:$DESTINO (versão $VERSAO)"
ssh "$HOST" "mkdir -p $DESTINO.novo && rm -rf $DESTINO.novo/*"
tar czf - -C "$TMP" index.html style.css script.js assets | ssh "$HOST" "tar xzf - -C $DESTINO.novo"
scp -q scripts/Caddyfile.site "$HOST:/opt/sites/casamento/Caddyfile"

# troca atômica da pasta publicada
ssh "$HOST" "set -e
  mkdir -p $DESTINO
  rm -rf $DESTINO.antigo
  mv $DESTINO $DESTINO.antigo
  mv $DESTINO.novo $DESTINO
  rm -rf $DESTINO.antigo
  chmod -R a+rX $DESTINO

  # contêiner antigo (file-server sem Caddyfile) é recriado com a config
  if docker ps -a --format '{{.Names}}' | grep -qx casamento-site &&
     ! docker inspect casamento-site --format '{{join .Config.Cmd \" \"}}' | grep -q Caddyfile; then
    echo '→ Recriando contêiner casamento-site com o Caddyfile'
    docker rm -f casamento-site >/dev/null
  fi

  if ! docker ps -a --format '{{.Names}}' | grep -qx casamento-site; then
    echo '→ Criando contêiner casamento-site'
    docker run -d --name casamento-site --restart unless-stopped \
      --network crm-oficina_default --network-alias casamento-site \
      --memory 64m \
      -v /opt/sites/casamento:/srv:ro \
      caddy:2-alpine caddy run --config /srv/Caddyfile --adapter caddyfile >/dev/null
  else
    # o contêiner monta a pasta-mãe: enxerga a nova pasta public sem reiniciar
    docker start casamento-site >/dev/null
    docker exec casamento-site caddy reload --config /srv/Caddyfile --adapter caddyfile
  fi
"
echo "✓ Publicado: https://casamento.194-242-56-253.sslip.io"
