#!/bin/sh
set -e

CERT_DIR=/etc/nginx/certs
CERT_FILE=$CERT_DIR/selfsigned.crt
KEY_FILE=$CERT_DIR/selfsigned.key

# Generate self-signed cert if it doesn't exist yet
if [ ! -f "$CERT_FILE" ] || [ ! -f "$KEY_FILE" ]; then
    echo "Generating self-signed certificate..."
    apk add --no-cache openssl 2>/dev/null || true
    openssl req -x509 \
        -newkey rsa:4096 \
        -keyout "$KEY_FILE" \
        -out "$CERT_FILE" \
        -days 3650 \
        -nodes \
        -subj "/CN=${PI_IP}" \
        -addext "subjectAltName=IP:${PI_IP}"
    echo "Certificate generated."
else
    echo "Certificate already exists, skipping generation."
fi

# Substitute environment variables in nginx config template
envsubst '${PI_IP}' < /etc/nginx/nginx.conf.template > /etc/nginx/nginx.conf

# Start nginx
exec nginx -g 'daemon off;'
