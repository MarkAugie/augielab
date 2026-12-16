#!/usr/bin/env bash
# fwinv-redfish.sh: OUT-OF-BAND firmware inventory. Asks each server's BMC (over the management network)
# for the parts the OS can't see: CPLD, voltage regulators, power supplies, NVSwitch / GPU baseboard, PCIe retimers.
# Prints ONE line of JSON per node. Paste it into augielab.dev/drift together with the fwinv.sh lines.
#
# Read-only: it only sends GET requests to /redfish/v1/UpdateService/FirmwareInventory and the entries listed there.
# No POST, PATCH or DELETE, no updates, no resets. It writes nothing except its own temporary folder, removed at the end.
#
#   bash fwinv-redfish.sh -u USER bmc-hosts.txt > fleet-bmc.jsonl
#
#   bmc-hosts.txt: one node per line, "node-name bmc-address". Use the same node name fwinv.sh prints (hostname -s),
#   so the page can join the two lines for that node:
#       gpu-node-01 10.0.0.11
#       gpu-node-02 10.0.0.12
#
# Options:
#   -u USER               BMC user (a read-only account is enough; please use one)
#   --password-file FILE  read the password from the first line of FILE. Without it, you are asked for the password.
#   --cacert FILE         trust BMC certificates signed by this CA (the safe way to use your own certificates)
#   --insecure            do NOT check the BMC's certificate. Off by default. Most BMCs ship with a self-signed
#                         certificate, so the check fails until real ones are installed. But without the check,
#                         anything answering on that address could be handed your BMC password. Only use it on a
#                         management network you trust.
#   --timeout N           seconds for each request (default 15); a whole BMC gets at most 12 times that
#
# The password is never put on a command line (other users could see it in "ps") and never stored by this script.
# Each request logs in on its own (no session is created, because that would need a POST), so a BMC may
# record many logins. One wrong password is tried only once per BMC, and the run stops after 3 refusals
# in a row, so it can't lock accounts across the fleet.
# Needs: bash, curl, jq.

export LC_ALL=C
set -u
user="" pwfile="" cacert="" insecure=0 tmo=15 hosts=""
die() { echo "fwinv-redfish.sh: $*" >&2; exit 2; }
say() { echo "$*" >&2; }
while [ $# -gt 0 ]; do
  case "$1" in
    -u|--user) [ $# -ge 2 ] || die "$1 needs a value"; user="$2"; shift 2 ;;
    --password-file) [ $# -ge 2 ] || die "$1 needs a file"; pwfile="$2"; shift 2 ;;
    --cacert) [ $# -ge 2 ] || die "$1 needs a file"; cacert="$2"; shift 2 ;;
    --insecure) insecure=1; shift ;;
    --timeout) [ $# -ge 2 ] || die "$1 needs a number"; tmo="$2"; shift 2 ;;
    -p|--password|--password=*) die "the password can't go on the command line: you'll be asked for it, or use --password-file" ;;
    -h|--help) sed -n '2,/^# Needs/p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    -*) die "unknown option $1 (see --help)" ;;
    *) [ -z "$hosts" ] || die "only one hosts file, please"; hosts="$1"; shift ;;
  esac
done
for c in curl jq timeout; do command -v "$c" >/dev/null 2>&1 || die "needs $c"; done
[ -n "$hosts" ] || die "give the hosts file (see --help)"
[ -r "$hosts" ] || die "can't read $hosts"
[ -n "$user" ] || die "give the BMC user with -u"
case "$user" in *:*) die "a user name can't contain ':'" ;; esac
[[ "$tmo" =~ ^[1-9][0-9]{0,2}$ ]] || die "--timeout needs a whole number of seconds"
[ -z "$cacert" ] || [ -r "$cacert" ] || die "can't read $cacert"

pw=""
if [ -n "$pwfile" ]; then
  [ -r "$pwfile" ] || die "can't read $pwfile"
  if [ -n "$(find -L "$pwfile" -prune -perm /077 2>/dev/null)" ]; then say "note: other users can read $pwfile; run: chmod 600 $pwfile"; fi
  IFS= read -r pw < "$pwfile" || true
  pw="${pw%$'\r'}"
else
  ( : < /dev/tty ) 2>/dev/null || die "no terminal to ask for the password: use --password-file"
  IFS= read -rs -p "BMC password for $user: " pw < /dev/tty; say ""
fi
[ -n "$pw" ] || die "empty password"
[ "$insecure" -eq 0 ] || say "note: --insecure: BMC certificates are not being checked"

umask 077
tmp="$(mktemp -d)" || die "can't make a temporary folder"
trap 'rm -rf "$tmp"' EXIT
trap 'exit 130' INT TERM

cfgq() { printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g'; }   # quote a value for curl's config format
# The settings, login included, go to curl through a pipe (-K -), never as arguments.
settings() {
  printf 'user = "%s:%s"\n' "$(cfgq "$user")" "$(cfgq "$pw")"
  printf 'request = "GET"\nproto = "=https"\nsilent\ngloboff\nnoproxy = "*"\nconnect-timeout = 5\nmax-time = %s\nheader = "Accept: application/json"\n' "$tmo"
  [ "$insecure" -eq 0 ] || echo insecure
  [ -z "$cacert" ] || printf 'cacert = "%s"\n' "$(cfgq "$cacert")"
}
# get ADDR PATH FILE -> prints the HTTP status (000 = no answer)
get() {
  { settings; printf 'url = "https://%s%s"\noutput = "%s"\nwrite-out = "%%{http_code}"\n' "$1" "$2" "$3"; } |
    timeout "$((tmo + 10))" curl -q -K - 2>"$tmp/err"
}

ok=0 skipped=0 refused=0
while read -r name addr _ || [ -n "${name:-}" ]; do
  case "$name" in ''|\#*) continue ;; esac
  addr="${addr:-$name}"
  if ! [[ "$addr" =~ ^[A-Za-z0-9._-]+(:[0-9]+)?$ || "$addr" =~ ^\[[0-9A-Fa-f:.]+\](:[0-9]+)?$ ]]; then say "$name: skipped, '$addr' isn't a BMC address"; skipped=$((skipped + 1)); continue; fi

  # 1. The list of entries (some BMCs send it in pages).
  path="/redfish/v1/UpdateService/FirmwareInventory"; : > "$tmp/list"; why=""; page=0
  while [ -n "$path" ] && [ "$page" -lt 20 ]; do
    page=$((page + 1)); rm -f "$tmp/page"
    code="$(get "$addr" "$path" "$tmp/page")"; rc=$?
    case "$code" in
      200) ;;
      401|403) why="login refused ($code)"; break ;;
      404) why="no Redfish FirmwareInventory on this BMC (404)"; break ;;
      000|'') case "$rc" in 60|51) why="certificate not trusted (use --cacert, or read about --insecure in --help)" ;; 6) why="address not found" ;; 28|124) why="no answer (timed out)" ;; *) why="no answer (curl error $rc)" ;; esac; break ;;
      *) why="BMC answered $code"; break ;;
    esac
    jq -r '.Members[]?["@odata.id"] // empty' "$tmp/page" >> "$tmp/list" 2>/dev/null || { why="the answer wasn't JSON"; break; }
    path="$(jq -r '.["Members@odata.nextLink"] // empty' "$tmp/page" 2>/dev/null)"
    case "$path" in ''|/redfish/v1/*) ;; *) path="" ;; esac
  done
  if [ -n "$why" ]; then
    say "$name: skipped, $why"; skipped=$((skipped + 1))
    case "$why" in "login refused"*) refused=$((refused + 1)); [ "$refused" -lt 3 ] || { say "Stopping: 3 logins refused in a row. Check the user and password before trying again (BMCs can lock accounts)."; break; } ;; esac
    continue
  fi
  refused=0

  # 2. Every entry, over one connection. Only plain paths under /redfish/v1/ are followed, so a BMC can't send the login elsewhere.
  listed="$(sort -u "$tmp/list" | grep -c .)"
  sort -u "$tmp/list" | grep -E '^/redfish/v1/[^"\\?#[:cntrl:]]+$' | sed 's/ /%20/g' | head -n 500 > "$tmp/ok"
  rm -rf "$tmp/m"; mkdir "$tmp/m"
  if [ -s "$tmp/ok" ]; then
    { settings; echo 'fail'; i=0
      while IFS= read -r p; do i=$((i + 1)); printf 'url = "https://%s%s"\noutput = "%s/m/%04d"\n' "$addr" "$p" "$tmp" "$i"; done < "$tmp/ok"; } |
      timeout "$((tmo * 12))" curl -q -K - 2>/dev/null
  fi
  : > "$tmp/items"
  for f in "$tmp"/m/*; do
    [ -f "$f" ] || continue
    jq -c 'select(type == "object" and (.Id != null or .Name != null) and .error == null) | {id: (.Id // "" | tostring), name: (.Name // "" | tostring), version: (.Version // "" | tostring)}' "$f" >> "$tmp/items" 2>/dev/null
  done
  got="$(grep -c . "$tmp/items")"
  if [ "$got" -eq 0 ]; then say "$name: skipped, the BMC listed $listed entries but none could be read"; skipped=$((skipped + 1)); continue; fi
  [ "$got" -ge "$listed" ] || say "$name: read $got of $listed entries"
  jq -cMs --arg host "$name" --argjson listed "$listed" --arg at "$(date -u +%Y-%m-%dT%H:%MZ)" \
    '{host: $host, source: "redfish", listed: $listed, read: length, oob: ., collected: $at}' "$tmp/items"
  ok=$((ok + 1))
done < "$hosts"
say "Done: $ok BMC(s) read, $skipped skipped."
[ "$ok" -gt 0 ]
