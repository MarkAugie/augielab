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
# Ctrl-C stops it at once.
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

BASE="/redfish/v1/UpdateService/FirmwareInventory"
MAXBYTES=1048576        # the most one answer may be (1 MB)
SAVE="$tmp/entries"     # the answers for one BMC

# ---------- talking to a BMC ----------

# Never trust a link a BMC sends. A safe path is plain text under /redfish/v1/: no quotes, backslashes,
# spaces or line breaks. (A line break could slip extra instructions to curl, such as another address.)
safe_path() { [[ "$1" =~ ^/redfish/v1/[^\"\\[:cntrl:][:space:]]+$ ]]; }

# Quote a value for curl's settings format.
quote() { printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g'; }

# The settings for every request. The login is in here, so this goes to curl through a pipe (-K -),
# never on the command line.
settings() {
  printf 'user = "%s:%s"\n' "$(quote "$user")" "$(quote "$pw")"
  echo 'request = "GET"'
  echo 'proto = "=https"'
  echo 'header = "Accept: application/json"'
  echo 'noproxy = "*"'
  echo 'silent'
  echo 'globoff'
  echo 'connect-timeout = 5'
  echo "max-time = $tmo"
  echo "max-filesize = $MAXBYTES"
  if [ "$insecure" -eq 1 ]; then echo 'insecure'; fi
  if [ -n "$cacert" ]; then printf 'cacert = "%s"\n' "$(quote "$cacert")"; fi
}

# Run curl with the settings from the pipe. $1 = the most seconds it may take.
# "ulimit -f" is a second size limit, for older curl versions that can't stop an answer of unknown length.
run_curl() { ( ulimit -f 2048; exec timeout --foreground "$1" curl -q -K - 2>/dev/null ); }

# Get one page: get ADDRESS PATH FILE. Prints the HTTP status (000 = no answer).
get() {
  {
    settings
    printf 'url = "https://%s%s"\n' "$1" "$2"
    printf 'output = "%s"\n' "$3"
    echo 'write-out = "%{http_code}"'
  } | run_curl "$((tmo + 10))"
}

# Why a request failed, in plain words: reason HTTP_STATUS CURL_EXIT_CODE
reason() {
  case "$2" in
    63|153) echo "the answer was too big"; return ;;
    28|124) echo "no answer (timed out)"; return ;;
    51|60) echo "certificate not trusted (use --cacert, or read about --insecure in --help)"; return ;;
    6) echo "address not found"; return ;;
  esac
  case "$1" in
    401|403) echo "login refused ($1)" ;;
    404) echo "no Redfish FirmwareInventory on this BMC (404)" ;;
    000|'') echo "no answer (curl error $2)" ;;
    *) echo "BMC answered $1" ;;
  esac
}

# ---------- step 1: which entries does this BMC have? ----------
# Writes their paths to $tmp/list. Sets $why if something went wrong, and cut_short=1 if there may be more.
read_list() {
  local addr="$1" path="$BASE" page=0 code rc
  why=""; cut_short=0; : > "$tmp/list"
  while [ -n "$path" ] && [ "$page" -lt 20 ]; do      # some BMCs send the list in pages
    page=$((page + 1)); rm -f "$tmp/page"
    code="$(get "$addr" "$path" "$tmp/page")"; rc=$?
    if [ "$code" != 200 ] || [ "$rc" -ne 0 ]; then why="$(reason "$code" "$rc")"; return; fi
    if ! jq -r '.Members[]?["@odata.id"] // empty' "$tmp/page" >> "$tmp/list" 2>/dev/null; then
      why="the answer wasn't JSON"; return
    fi
    path="$(jq -r '.["Members@odata.nextLink"] // empty' "$tmp/page" 2>/dev/null)"
    if [ -n "$path" ] && ! safe_path "$path"; then
      say "$name: ignored a next-page link that isn't a plain Redfish path"; path=""; cut_short=1
    fi
  done
  if [ -n "$path" ]; then cut_short=1; fi      # more than 20 pages
}

# ---------- step 2: read every entry ----------
# One file per entry in $SAVE, over one connection.
read_entries() {
  local addr="$1" n=0 path
  rm -rf "$SAVE"; mkdir "$SAVE"; : > "$tmp/urls"
  while IFS= read -r path; do
    path="${path// /%20}"
    case "$path" in *'?'*|*'#'*) continue ;; esac
    safe_path "$path" || continue
    n=$((n + 1)); [ "$n" -le 500 ] || break
    printf 'url = "https://%s%s"\noutput = "%s/%04d"\n' "$addr" "$path" "$SAVE" "$n" >> "$tmp/urls"
  done < <(sort -u "$tmp/list")
  [ "$n" -gt 0 ] || return 0
  { settings; echo 'fail'; cat "$tmp/urls"; } | run_curl "$((tmo * 12))"
}

# Keep only the Id, Name, Version and State of each entry.
pick_fields() {
  local f
  : > "$tmp/items"
  for f in "$SAVE"/*; do
    [ -f "$f" ] || continue
    jq -c '
      select(type == "object" and .error == null and (.Id != null or .Name != null))
      | { id:      (.Id      // "" | tostring),
          name:    (.Name    // "" | tostring),
          version: (.Version // "" | tostring),
          state:   (.Status.State? // "" | tostring) }
      | map_values(.[0:200])' "$f" >> "$tmp/items" 2>/dev/null
  done
}

# ---------- the fleet ----------
ok=0 skipped=0 refused=0
skip() { say "$name: skipped, $1"; skipped=$((skipped + 1)); }

while read -r name addr _ || [ -n "${name:-}" ]; do
  name="${name#$'\xef\xbb\xbf'}"; name="${name%$'\r'}"; addr="${addr%$'\r'}"      # files saved on Windows
  case "$name" in ''|\#*) continue ;; esac
  addr="${addr:-$name}"
  if ! [[ "$addr" =~ ^[A-Za-z0-9._-]+(:[0-9]+)?$ || "$addr" =~ ^\[[0-9A-Fa-f:.]+\](:[0-9]+)?$ ]]; then
    skip "that isn't a BMC address"; continue
  fi

  read_list "$addr"
  if [ -n "$why" ]; then
    skip "$why"
    case "$why" in "login refused"*) refused=$((refused + 1)) ;; esac
    if [ "$refused" -ge 3 ]; then
      say "Stopping: 3 logins refused in a row. Check the user and password before trying again (BMCs can lock accounts)."
      break
    fi
    continue
  fi
  refused=0

  read_entries "$addr"
  pick_fields
  listed="$(sort -u "$tmp/list" | grep -c .)"
  got="$(grep -c . "$tmp/items")"
  listed=$((listed + cut_short))      # so the page knows this node was only partly read
  if [ "$got" -eq 0 ]; then skip "the BMC listed $listed entries but none could be read"; continue; fi
  [ "$got" -ge "$listed" ] || say "$name: read $got of $listed entries"

  jq -cMs --arg host "$name" --argjson listed "$listed" --arg at "$(date -u +%Y-%m-%dT%H:%MZ)" \
    '{host: $host, source: "redfish", listed: $listed, read: length, oob: ., collected: $at}' "$tmp/items"
  ok=$((ok + 1))
done < "$hosts"

say "Done: $ok BMC(s) read, $skipped skipped."
[ "$ok" -gt 0 ]
