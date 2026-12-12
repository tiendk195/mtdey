#!/usr/bin/env bash
# MTDEY — deploy tĩnh bằng nginx + Let's Encrypt
# Dùng:  sudo bash deploy.sh mtdey.domain-cua-may.com [/duong/dan/web]
set -euo pipefail

DOMAIN="${1:-}"
SRC="${2:-$(cd "$(dirname "$0")" && pwd)/web}"
ROOT="/var/www/mtdey"

if [ -z "$DOMAIN" ]; then
  echo "Thiếu domain. Ví dụ: sudo bash deploy.sh mtdey.abc.com"
  exit 1
fi
if [ ! -f "$SRC/index.html" ]; then
  echo "Không thấy $SRC/index.html — kiểm tra lại đường dẫn thư mục web."
  exit 1
fi

echo "==> Cài nginx / certbot (nếu chưa có)"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq nginx certbot python3-certbot-nginx rsync >/dev/null

echo "==> Copy file vào $ROOT"
mkdir -p "$ROOT"
rsync -a --delete "$SRC"/ "$ROOT"/
chown -R www-data:www-data "$ROOT"

echo "==> Tạo cấu hình nginx cho $DOMAIN"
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

echo "==> Kiểm tra cấu hình nginx"
nginx -t

echo "==> Reload nginx"
systemctl reload nginx

echo "==> Xin SSL cho $DOMAIN"
if certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email --redirect; then
  echo
  echo "XONG: https://$DOMAIN"
else
  echo
  echo "Chưa xin được SSL (kiểm tra DNS đã trỏ về IP máy này chưa). Trang vẫn chạy tạm ở http://$DOMAIN"
fi
