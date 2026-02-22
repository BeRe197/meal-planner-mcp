#!/bin/sh
set -e

CERT_DIR=/etc/nginx/certs
CERT_FILE=$CERT_DIR/selfsigned.crt
KEY_FILE=$CERT_DIR/selfsigned.key

# Fail fast with a human-readable message if PI_IP is missing.
# Without it the openssl -addext flag produces "subjectAltName=IP:" (no value)
# which causes a cryptic error and an infinite restart loop.
if [ -z "${PI_IP}" ]; then
    echo ""
    echo "ERROR: PI_IP environment variable is not set."
    echo "       Add it to your .env file with the Pi's local IP address, e.g.:"
    echo "         PI_IP=192.168.1.100"
    echo ""
    exit 1
fi

# Generate self-signed cert if it doesn't exist yet
if [ ! -f "$CERT_FILE" ] || [ ! -f "$KEY_FILE" ]; then
    echo "Generating self-signed certificate for ${PI_IP}..."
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
