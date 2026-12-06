#!/usr/bin/env bash
# Envia dist/ por FTPS. Usa FTP_HOST, FTP_USER, LFTP_PASSWORD e FTP_DIR.
# Não apaga arquivos no servidor. O index.html vai por último, depois dos assets.
set -euo pipefail

lftp <<EOF
set cmd:fail-exit true
set ftp:ssl-force ${FTP_SSL:-true}
set ftp:ssl-protect-data true
set ssl:verify-certificate true
set net:max-retries 2
set net:timeout 20
open --env-password -u "$FTP_USER" "$FTP_HOST"
mkdir -p -f "$FTP_DIR/assets"
mirror --reverse --verbose dist/assets "$FTP_DIR/assets"
put -O "$FTP_DIR" dist/index.html
EOF
