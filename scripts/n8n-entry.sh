#!/bin/sh
# Import + publish WA Ops Copilot workflows, then run n8n.
# Fixed workflow IDs (see workflows/*.json) let us publish deterministically.
set -e

IDS="wa-inbound-router wa-payment-reminder wa-daily-digest wa-approve-handoff"

echo "[n8n-entry] importing workflows..."
n8n import:workflow --separate --input=/workflows || true

echo "[n8n-entry] starting n8n..."
n8n start &
N8N_PID=$!

# Wait until n8n HTTP is up (busybox wget is available in the image).
i=0
while [ $i -lt 90 ]; do
  if wget -q -O /dev/null http://localhost:5678/healthz 2>/dev/null; then
    echo "[n8n-entry] n8n is up"
    break
  fi
  i=$((i + 1))
  sleep 2
done

# Re-import (schema now exists on fresh DB) and publish each workflow.
sleep 3
n8n import:workflow --separate --input=/workflows || true
for id in $IDS; do
  echo "[n8n-entry] publishing $id"
  n8n publish:workflow --id="$id" || true
done

echo "[n8n-entry] ready"
wait $N8N_PID
