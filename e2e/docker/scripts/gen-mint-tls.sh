#!/bin/sh
# Writes a throwaway CA plus postgres, mint RPC and Orchard client certificates into /tls, once per volume.
set -eu

OUT=/tls
POSTGRES_HOST="${POSTGRES_HOST:?set POSTGRES_HOST to the postgres service name}"
MINT_RPC_HOST="${MINT_RPC_HOST:?set MINT_RPC_HOST to the mint service name}"
# uid/gid of the postgres user in the postgres:alpine image
POSTGRES_UID="${POSTGRES_UID:-70}"

FILES="postgres/server.crt postgres/server.key mintd/server.pem mintd/server.key mintd/ca.pem orchard/ca.pem orchard/client.pem orchard/client.key"

missing=""
for f in $FILES; do
    [ -s "$OUT/$f" ] || missing="$missing $f"
done
if [ -z "$missing" ]; then
    echo "==> TLS certificates already in $OUT"
    exit 0
fi
echo "==> generating TLS certificates (missing:$missing)"

apk add --no-cache openssl >/dev/null
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

openssl req -x509 -new -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -days 3650 \
    -subj "/CN=orchard-e2e-ca" -keyout "$WORK/ca.key" -out "$WORK/ca.pem" \
    -addext "basicConstraints=critical,CA:TRUE" -addext "keyUsage=critical,keyCertSign,cRLSign" 2>/dev/null

# issue <name> <common name> <extendedKeyUsage> [subjectAltName]
issue() {
    {
        echo "basicConstraints=critical,CA:FALSE"
        echo "keyUsage=critical,digitalSignature"
        echo "extendedKeyUsage=$3"
        [ -z "${4:-}" ] || echo "subjectAltName=$4"
    } > "$WORK/$1.ext"
    openssl req -new -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes \
        -subj "/CN=$2" -keyout "$WORK/$1.key" -out "$WORK/$1.csr" 2>/dev/null
    openssl x509 -req -in "$WORK/$1.csr" -CA "$WORK/ca.pem" -CAkey "$WORK/ca.key" -days 3650 \
        -extfile "$WORK/$1.ext" -out "$WORK/$1.pem" 2>/dev/null
}

issue postgres "$POSTGRES_HOST" serverAuth "DNS:$POSTGRES_HOST,DNS:localhost"
issue mintd "$MINT_RPC_HOST" serverAuth "DNS:$MINT_RPC_HOST,DNS:localhost"
issue orchard orchard clientAuth

rm -rf "$OUT/postgres" "$OUT/mintd" "$OUT/orchard"
mkdir -p "$OUT/postgres" "$OUT/mintd" "$OUT/orchard"

cp "$WORK/postgres.pem" "$OUT/postgres/server.crt"
cp "$WORK/postgres.key" "$OUT/postgres/server.key"
# postgres refuses a key not owned by its own user with mode 0600
chown -R "$POSTGRES_UID:$POSTGRES_UID" "$OUT/postgres"
chmod 600 "$OUT/postgres/server.key"

cp "$WORK/mintd.pem" "$OUT/mintd/server.pem"
cp "$WORK/mintd.key" "$OUT/mintd/server.key"
cp "$WORK/ca.pem" "$OUT/mintd/ca.pem"

cp "$WORK/orchard.pem" "$OUT/orchard/client.pem"
cp "$WORK/orchard.key" "$OUT/orchard/client.key"
cp "$WORK/ca.pem" "$OUT/orchard/ca.pem"

echo "==> TLS certificates written to $OUT"
