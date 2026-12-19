#!/usr/bin/env bash
# Live probes against a running server (default http://localhost:3000):
# host-header poisoning, exposed files, source maps, framework fingerprint.
BASE="${1:-http://localhost:3000}"
vuln=0
loc=$(curl -s -o /dev/null -w "%{redirect_url}" -H "Host: evil.example" "$BASE/admin")
if [[ "$loc" == *evil.example* ]]; then echo "VULNERABLE  Host header poisoning: /admin redirects to $loc"; vuln=$((vuln+1)); else echo "blocked     Host header poisoning (Location: ${loc:-relative})"; fi
loc=$(curl -s -o /dev/null -w "%{redirect_url}" -H "X-Forwarded-Host: evil.example" "$BASE/admin")
if [[ "$loc" == *evil.example* ]]; then echo "VULNERABLE  X-Forwarded-Host poisoning: $loc"; vuln=$((vuln+1)); else echo "blocked     X-Forwarded-Host poisoning"; fi
for f in /.env /.env.local /.git/config /package.json /next.config.ts /security/attack.ts /_next/../.env.local; do
  code=$(curl -s -o /tmp/probe.out -w "%{http_code}" --path-as-is "$BASE$f")
  if [[ "$code" == 200 ]] && ! grep -qi "<html" /tmp/probe.out; then echo "VULNERABLE  $f is served"; vuln=$((vuln+1)); else echo "blocked     $f ($code)"; fi
done
maps=$(curl -s "$BASE/admin/login" | grep -o '/_next/static/[^"]*\.js' | head -3)
for m in $maps; do code=$(curl -s -o /dev/null -w "%{http_code}" "$BASE$m.map"); [[ "$code" == 200 ]] && { echo "VULNERABLE  source map exposed: $m.map"; vuln=$((vuln+1)); }; done
[[ -n "$maps" ]] && echo "checked     source maps for $(echo "$maps" | wc -l) scripts"
hdr=$(curl -sI "$BASE/admin/login" | grep -i "x-powered-by"); [[ -n "$hdr" ]] && { echo "VULNERABLE  fingerprint: $hdr"; vuln=$((vuln+1)); } || echo "blocked     X-Powered-By fingerprint"
csp=$(curl -sI "$BASE/admin/login" | grep -i "^content-security-policy" | grep -o "script-src[^;]*")
if [[ "$csp" == *unsafe-inline* || -z "$csp" ]]; then echo "VULNERABLE  dashboard CSP allows inline scripts: $csp"; vuln=$((vuln+1)); else echo "blocked     inline scripts ($csp)"; fi
n1=$(curl -sI "$BASE/admin/login" | grep -io "nonce-[^' ]*" | head -1); n2=$(curl -sI "$BASE/admin/login" | grep -io "nonce-[^' ]*" | head -1)
[[ -n "$n1" && "$n1" == "$n2" ]] && { echo "VULNERABLE  CSP nonce is reused between requests"; vuln=$((vuln+1)); }
# F46 — CORS must never allow credentials for arbitrary sites
acc=$(curl -sI -X OPTIONS -H "Origin: https://evil.example" -H "Access-Control-Request-Method: POST" "$BASE/api/bookings" | grep -i "access-control-allow-credentials: true")
[[ -n "$acc" ]] && { echo "VULNERABLE  F46 CORS allows credentials for any site"; vuln=$((vuln+1)); } || echo "blocked     F46 CORS with credentials"
# F47 — HTTP method override header must not turn a GET into a DELETE
code=$(curl -s -o /dev/null -w "%{http_code}" -X POST -H "X-HTTP-Method-Override: DELETE" -H "content-type: application/json" -d '{}' "$BASE/api/places/x")
[[ "$code" == 200 ]] && { echo "VULNERABLE  F47 method override honoured"; vuln=$((vuln+1)); } || echo "blocked     F47 method override ($code)"
# F48 — web cache deception: private API answer served under a static-looking URL
code=$(curl -s -o /dev/null -w "%{http_code}" "$BASE/api/auth/me.css")
[[ "$code" == 200 ]] && { echo "VULNERABLE  F48 /api/auth/me.css answers"; vuln=$((vuln+1)); } || echo "blocked     F48 cache deception ($code)"
# F49 — encoded path to slip past the dashboard redirect
for pth in "/%61dmin" "/admin%2f" "/ADMIN" "//admin" "/admin/..%2fadmin"; do
  body=$(curl -s --path-as-is "$BASE$pth"); code=$(curl -s -o /dev/null -w "%{http_code}" --path-as-is "$BASE$pth")
  if [[ "$code" == 200 && "$body" == *"الإحصائيات"* ]]; then echo "VULNERABLE  F49 dashboard reached via $pth"; vuln=$((vuln+1)); fi
done; echo "checked     F49 encoded dashboard paths"
# F50 — oversized headers must be refused, not crash the server
code=$(curl -s -o /dev/null -w "%{http_code}" -H "Cookie: a=$(head -c 40000 /dev/zero | tr '\0' x)" "$BASE/admin/login")
after=$(curl -s -o /dev/null -w "%{http_code}" "$BASE/admin/login")
[[ "$after" != 200 ]] && { echo "VULNERABLE  F50 server down after a 40 KB header"; vuln=$((vuln+1)); } || echo "blocked     F50 oversized header ($code), server still up"
echo "$vuln live findings"
