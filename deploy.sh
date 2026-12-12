#!/usr/bin/env bash
# MTDEY — static deploy with nginx + Let's Encrypt
# Usage:  sudo bash deploy.sh mtdey.your-domain.com [/path/to/web]
set -euo pipefail

DOMAIN="${1:-}"
SRC="${2:-$(cd "$(dirname "$0")" && pwd)/web}"
ROOT="/var/www/mtdey"

if [ -z "$DOMAIN" ]; then
  echo "Missing domain. Example: sudo bash deploy.sh mtdey.abc.com"
  exit 1
fi
if [ ! -f "$SRC/index.html" ]; then
  echo "$SRC/index.html not found — check the web directory path."
  exit 1
fi

echo "==> Installing nginx / certbot (if missing)"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq nginx certbot python3-certbot-nginx rsync >/dev/null

echo "==> Copying files to $ROOT"
mkdir -p "$ROOT"
rsync -a --delete "$SRC"/ "$ROOT"/
chown -R www-data:www-data "$ROOT"

echo "==> Writing nginx configuration for $DOMAIN"
cat > /etc/nginx/sites-available/mtdey <<NGINX
server {
    listen 80;
    server_name $DOMAIN;
    root $ROOT;
    index index.html;

    location / { try_files \$uri \$uri/ /index.html; }

    location ~* \.(js|css|svg|jpg|jpeg|png|webp|gif|woff2)\$ {
        expires 30d;
        add_header Cache-Control "public";
    }
    location = /index.html { add_header Cache-Control "no-cache"; }

    gzip on;
    gzip_types text/css application/javascript application/json image/svg+xml;
}
NGINX

ln -sf /etc/nginx/sites-available/mtdey /etc/nginx/sites-enabled/mtdey

echo "==> Validating nginx configuration"
nginx -t

echo "==> Reloading nginx"
systemctl reload nginx

echo "==> Requesting SSL certificate for $DOMAIN"
if certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email --redirect; then
  echo
  echo "DONE: https://$DOMAIN"
else
  echo
  echo "SSL certificate not issued (check that DNS points to this machine). The site is temporarily served at http://$DOMAIN"
fi
