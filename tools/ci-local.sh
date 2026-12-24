#!/usr/bin/env bash
#
# Runs the backend CI suite — schema, migrations, seed and all the endpoint
# assertions — against a throwaway Postgres 16 container on this machine.
#
# The point is to stop learning about broken assertions from a push. The
# assertions themselves are not duplicated here: this extracts the "Boot
# against a real database" step out of .github/workflows/ci.yml and runs that,
# so there is one copy of the checks and it is the one CI runs.
#
# There is no psql client on the dev box, which is why this looked impossible
# for a while. It isn't: a shim on PATH forwards psql to the container, reading
# any -f file on the host and piping it in, since the container cannot see host
# paths.
#
# Usage:  tools/ci-local.sh
# Needs:  docker, jq, python3 (with pyyaml), node

set -euo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORK="$(mktemp -d)"
# Named and numbered per run: with fixed ones, a second run started by removing
# the first one's database from under it.
CONTAINER="ci-local-pg-$$"
free_port() { python3 -c 'import socket; s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])'; }
PGPORT_HOST="$(free_port)"
API_PORT="$(free_port)"

cleanup() {
  docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

echo "--- starting postgres 16 ---"
docker run -d --name "$CONTAINER" \
  -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=cowrie_db \
  -p "$PGPORT_HOST:5432" postgres:16 >/dev/null

# Probe with a real query over TCP against the real database, not pg_isready.
# The postgres image's entrypoint starts a temporary server on the unix socket
# to run initdb, and pg_isready reports that one as ready — before cowrie_db is
# created and before the TCP listener exists. Breaking on it means the next
# command hits the temporary server as it shuts down to restart for real.
ready() {
  docker exec -e PGPASSWORD=postgres "$CONTAINER" \
    psql -h 127.0.0.1 -U postgres -d cowrie_db -qtA -c 'SELECT 1' >/dev/null 2>&1
}
for _ in $(seq 1 60); do
  ready && break
  sleep 1
done
# Say why. "did not come up" on its own sends you guessing at the container
# when the usual cause is the published port already being held by something
# else, which shows up plainly in the logs and in the container state.
ready || {
  echo "postgres did not come up. container state:"
  docker ps -a --filter "name=$CONTAINER" --format '  {{.Names}} {{.Status}} {{.Ports}}'
  echo "  --- last 20 log lines ---"
  docker logs "$CONTAINER" 2>&1 | tail -20 | sed 's/^/  /'
  echo "  --- listeners on $PGPORT_HOST ---"
  ss -ltnp 2>/dev/null | grep ":$PGPORT_HOST" | sed 's/^/  /' || echo "  (none)"
  exit 1
}

# psql shim. Arguments pass through untouched except -f, whose file is read
# here and fed over stdin — apply-migrations.sh already uses `-f -` for the
# same reason (the postgres user cannot traverse /home/admin in production).
mkdir -p "$WORK/bin"
cat > "$WORK/bin/psql" <<EOF
#!/usr/bin/env bash
args=(); file=""
while [ \$# -gt 0 ]; do
  case "\$1" in
    -f) file="\$2"; shift 2 ;;
    *)  args+=("\$1"); shift ;;
  esac
done
if [ -n "\$file" ] && [ "\$file" != "-" ]; then
  docker exec -i -e PGPASSWORD=postgres $CONTAINER psql "\${args[@]}" -f - < "\$file"
else
  docker exec -i -e PGPASSWORD=postgres $CONTAINER psql "\${args[@]}" \${file:+-f -}
fi
EOF
chmod +x "$WORK/bin/psql"

echo "--- extracting the assertions from ci.yml ---"
python3 - "$REPO" "$WORK" "$API_PORT" <<'PY'
import re, sys, yaml
repo, work, port = sys.argv[1:4]
out = f"{work}/boot.sh"
wf = yaml.safe_load(open(f"{repo}/.github/workflows/ci.yml"))
steps = wf["jobs"]["backend"]["steps"]
step = next(s for s in steps if s.get("name") == "Boot against a real database")
# The workflow has a machine to itself. Here the port and the scratch files are
# this run's own, so two runs cannot read each other's results.
run = step["run"].replace("localhost:3999", f"localhost:{port}")
run = re.sub(r"/tmp/(?=[\w$-]+\.(?:log|json|sql)\b)", f"{work}/", run)
open(out, "w").write(run)
print(f"  {len(step['run'].splitlines())} lines")
PY

[ -d "$REPO/backend/node_modules" ] || (cd "$REPO/backend" && npm ci >/dev/null)

echo "--- running ---"
cd "$REPO/backend"
PATH="$WORK/bin:$PATH" \
PGHOST=localhost PGPORT="$PGPORT_HOST" PGUSER=postgres PGPASSWORD=postgres \
PGDATABASE=cowrie_db INGEST_API_KEY=ci-test-key PORT="$API_PORT" \
  bash "$WORK/boot.sh"
