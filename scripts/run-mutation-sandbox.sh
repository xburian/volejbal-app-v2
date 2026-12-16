#!/usr/bin/env bash
# Offload Stryker mutation testing across 4 parallel Vercel Sandboxes (Hobby-safe).
# Usage:
#   ./scripts/run-mutation-sandbox.sh            # runs all 4 tiers
#   ./scripts/run-mutation-sandbox.sh 1 2        # runs only tier 1 and tier 2
#
# Optional env vars:
#   SBX_SCOPE            Vercel team slug (default: xburians-projects)
#   SBX_PROJECT          Vercel project name (default: volejbal-app-v2)
#   SBX_VCPUS            vCPUs per sandbox (default: 4, Hobby max: 4)
#   SBX_TIMEOUT          Sandbox session timeout (default: 30m, Hobby max: 45m)
#   STRYKER_CONCURRENCY  Stryker worker concurrency (default: 4)
#   SBX_SNAPSHOT         Existing base snapshot ID to reuse (skips npm ci builder)

set -euo pipefail

SBX_SCOPE="${SBX_SCOPE:-xburians-projects}"
SBX_PROJECT="${SBX_PROJECT:-volejbal-app-v2}"
SBX_VCPUS="${SBX_VCPUS:-4}"
SBX_TIMEOUT="${SBX_TIMEOUT:-30m}"
STRYKER_CONCURRENCY="${STRYKER_CONCURRENCY:-4}"

TIERS=("$@")
if [ ${#TIERS[@]} -eq 0 ]; then
  TIERS=(1 2 3 4)
fi

RUN_ID="$$"
BASE_SANDBOX="stryker-base-${RUN_ID}"
CREATED_SANDBOXES=()
TEMP_SNAPSHOT_ID=""
TARBALL=""

sb() {
  local sub="$1"
  shift
  vercel sandbox "$sub" --scope "$SBX_SCOPE" --project "$SBX_PROJECT" "$@"
}

# Older bundled `vercel sandbox exec` versions may exit 0 even when the remote command fails.
remote_exec() {
  local name="$1"
  local script="$2"
  local log
  log=$(mktemp)
  sb exec --timeout "$SBX_TIMEOUT" "$name" -- \
    sh -c 'sh -c "$0"; echo "__sbx_exit=$?"' "$script" | tee "$log"
  local code
  code=$(sed -n 's/^__sbx_exit=//p' "$log" | tail -n 1)
  rm -f "$log"
  return "${code:-1}"
}

cleanup() {
  local exit_code=$?
  set +e
  if [ -n "$TARBALL" ] && [ -f "$TARBALL" ]; then
    rm -f "$TARBALL"
  fi
  for sbx_name in "${CREATED_SANDBOXES[@]}"; do
    echo "🧹 Removing sandbox: $sbx_name"
    sb remove "$sbx_name" >/dev/null 2>&1 || true
  done
  if [ -n "$TEMP_SNAPSHOT_ID" ]; then
    echo "🧹 Deleting temporary snapshot: $TEMP_SNAPSHOT_ID"
    sb snapshots delete "$TEMP_SNAPSHOT_ID" >/dev/null 2>&1 || true
  fi
  exit "$exit_code"
}
trap cleanup EXIT INT TERM

mkdir -p reports/mutation

# Package tracked + untracked non-ignored source files (excluding node_modules, reports, .git)
TARBALL=$(mktemp /tmp/stryker-src-XXXXXX.tgz)
git ls-files -z --cached --others --exclude-standard | \
  COPYFILE_DISABLE=1 tar -czf "$TARBALL" --null -T -

SNAPSHOT_ID="${SBX_SNAPSHOT:-}"

if [ -z "$SNAPSHOT_ID" ]; then
  echo "📦 Creating base builder sandbox ($BASE_SANDBOX) with --vcpus $SBX_VCPUS --timeout $SBX_TIMEOUT..."
  CREATED_SANDBOXES+=("$BASE_SANDBOX")
  sb create --name "$BASE_SANDBOX" --non-persistent --vcpus "$SBX_VCPUS" --timeout "$SBX_TIMEOUT" \
    --tag "app=$SBX_PROJECT" --tag "task=stryker-base" --silent

  sb copy "$TARBALL" "${BASE_SANDBOX}:/tmp/src.tgz"
  remote_exec "$BASE_SANDBOX" '
    set -e
    mkdir -p /vercel/sandbox/app
    tar -xzf /tmp/src.tgz -C /vercel/sandbox/app
    rm -f /tmp/src.tgz
    cd /vercel/sandbox/app
    npm ci
  '

  echo "📸 Taking base snapshot (stops $BASE_SANDBOX)..."
  SNAPSHOT_ID=$(sb snapshot "$BASE_SANDBOX" --stop --expiration 1d 2>&1 | grep -oE 'snap_[A-Za-z0-9_-]+' | head -n 1 || true)
  if [ -z "$SNAPSHOT_ID" ]; then
    echo "❌ Failed to capture snapshot ID" >&2
    exit 1
  fi
  TEMP_SNAPSHOT_ID="$SNAPSHOT_ID"
  echo "✅ Base snapshot ready: $SNAPSHOT_ID"

  sb remove "$BASE_SANDBOX" >/dev/null 2>&1 || true
  CREATED_SANDBOXES=()
else
  echo "♻️  Reusing provided snapshot: $SNAPSHOT_ID"
fi

run_tier() {
  local tier="$1"
  local sbx_name="stryker-tier${tier}"
  local log_file="reports/mutation/tier${tier}.log"

  echo "🚀 [$sbx_name] Starting sandbox from snapshot $SNAPSHOT_ID..."
  sb create --name "$sbx_name" --non-persistent --snapshot "$SNAPSHOT_ID" \
    --vcpus "$SBX_VCPUS" --timeout "$SBX_TIMEOUT" \
    --tag "app=$SBX_PROJECT" --tag "task=stryker-tier${tier}" --silent || {
      sleep 2
      sb create --name "$sbx_name" --non-persistent --snapshot "$SNAPSHOT_ID" \
        --vcpus "$SBX_VCPUS" --timeout "$SBX_TIMEOUT" \
        --tag "app=$SBX_PROJECT" --tag "task=stryker-tier${tier}" --silent
    }

  # Refresh source tree while preserving cached node_modules from snapshot
  sb copy "$TARBALL" "${sbx_name}:/tmp/src.tgz" || {
    sleep 2
    sb copy "$TARBALL" "${sbx_name}:/tmp/src.tgz"
  }
  remote_exec "$sbx_name" "
    set -e
    cd /vercel/sandbox/app
    rm -rf reports
    tar --warning=no-unknown-keyword -xzf /tmp/src.tgz -C /vercel/sandbox/app
    rm -f /tmp/src.tgz
    npm run test:mutate:tier${tier} -- --concurrency ${STRYKER_CONCURRENCY} --force
  " > "$log_file" 2>&1

  sb copy "${sbx_name}:/vercel/sandbox/app/reports/mutation/mutation.json" "reports/mutation/tier${tier}.json"
  sb copy "${sbx_name}:/vercel/sandbox/app/reports/mutation/mutation.html" "reports/mutation/tier${tier}.html"
  echo "✅ [$sbx_name] Completed -> reports/mutation/tier${tier}.{json,html}"
}

PIDS=()
TIER_NAMES=()
for tier in "${TIERS[@]}"; do
  CREATED_SANDBOXES+=("stryker-tier${tier}")
  TIER_NAMES+=("$tier")
  run_tier "$tier" &
  PIDS+=($!)
  sleep 2
done

FAILED=0
for i in "${!PIDS[@]}"; do
  pid="${PIDS[$i]}"
  tier="${TIER_NAMES[$i]}"
  if ! wait "$pid"; then
    echo "❌ Tier $tier failed (see reports/mutation/tier${tier}.log)" >&2
    FAILED=1
  fi
done

if [ "$FAILED" -ne 0 ]; then
  exit 1
fi

echo "🎉 All requested mutation tiers completed cleanly!"
