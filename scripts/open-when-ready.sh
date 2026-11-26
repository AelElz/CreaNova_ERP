#!/usr/bin/env bash
# Waits until the web app answers, then opens it in the default browser.
URL="${1:-http://localhost:3000}"
for _ in $(seq 1 120); do
  if curl -s -o /dev/null -m 2 "$URL/login"; then
    echo ""
    echo "  ✅  CreaNova Hub is ready → $URL"
    echo ""
    if command -v open >/dev/null; then open "$URL"; elif command -v xdg-open >/dev/null; then xdg-open "$URL" >/dev/null 2>&1; fi
    exit 0
  fi
  sleep 1
done
echo "  ⚠️  The web app did not answer after 2 minutes — check the [web] logs above."
