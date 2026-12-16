#!/usr/bin/env bash
# shellcheck disable=SC2034  # the f_* variables are read by name in the loop at the end
# fwinv.sh: firmware and driver inventory for one GPU node, as ONE line of JSON.
# Read-only: it only reads versions (dmidecode, ipmitool, nvidia-smi, /sys, /proc). It changes nothing.
# From augielab.dev/drift. Paste the lines from many nodes into that page to find drift.
#
#   One node:    sudo bash fwinv.sh
#   Many nodes:  for h in $(cat hosts.txt); do ssh -o BatchMode=yes -o ConnectTimeout=5 "$h" 'sudo bash -s' < fwinv.sh || echo "$h: no answer" >&2; done > fleet.jsonl
#
# Run with sudo for BIOS (dmidecode) and BMC (ipmitool); without it those show "needs sudo".
# Anything a node doesn't have (no BMC inside a VM, no InfiniBand) shows "n/a".
# Several different values on one node are joined with ";" (some versions contain commas).

export LC_ALL=C
T() { timeout 20 "$@" 2>/dev/null; }
have() { command -v "$1" >/dev/null 2>&1; }
uniq_join() { sort -u | sed '/^$/d' | paste -sd ';' -; }   # many values -> "a;b" (one value = all the same)
trim() { sed 's/^ *//; s/ *$//'; }
esc() { sed 's/\\/\\\\/g; s/"/\\"/g' | tr -d '\000-\037'; }
ROOT=0; [ "$(id -u)" -eq 0 ] && ROOT=1
needs() { if [ "$ROOT" -eq 1 ]; then echo "n/a"; else echo "needs sudo"; fi; }

f_host="$(hostname -s 2>/dev/null || hostname)"
# systemd-detect-virt prints "none" and exits 1 on bare metal, so take its output, not its exit code.
f_virt="$(T systemd-detect-virt)"; f_virt="${f_virt:-unknown}"
# shellcheck source=/dev/null
f_os="$(. /etc/os-release 2>/dev/null; echo "${ID:-?} ${VERSION_ID:-?}")"
f_kernel="$(uname -r)"
f_microcode="$(awk -F': *' '/^microcode/{print $2; exit}' /proc/cpuinfo 2>/dev/null)"
f_cpu="$(awk -F': *' '/^model name/{print $2; exit}' /proc/cpuinfo 2>/dev/null | sed 's/  */ /g')"

if [ "$ROOT" -eq 1 ] && have dmidecode; then
  f_model="$(T dmidecode -s system-product-name | head -1)"
  f_bios="$(T dmidecode -s bios-version | head -1)"
  f_bios_date="$(T dmidecode -s bios-release-date | head -1)"
else f_model="$(needs)"; f_bios="$(needs)"; f_bios_date="$(needs)"; fi

ipmi_dev=0; for d in /dev/ipmi0 /dev/ipmi/0 /dev/ipmidev/0; do [ -e "$d" ] && ipmi_dev=1; done
if [ "$ROOT" -eq 1 ] && have ipmitool && [ "$ipmi_dev" -eq 1 ]; then
  f_bmc="$(T ipmitool mc info | awk -F': *' '/Firmware Revision/{print $2; exit}')"; f_bmc="${f_bmc:-unknown}"
elif [ "$f_virt" != none ] && [ "$f_virt" != unknown ]; then f_bmc="n/a (VM)"
else f_bmc="$(needs)"; fi

f_gpu="n/a"; f_gpus=0; f_driver="n/a"; f_vbios="n/a"; f_inforom="n/a"
if have nvidia-smi; then
  q="$(T nvidia-smi --query-gpu=name,driver_version,vbios_version,inforom.img --format=csv,noheader)"
  if [ -n "$q" ]; then
    f_gpus="$(printf '%s\n' "$q" | grep -c .)"
    f_gpu="$(printf '%s\n' "$q" | cut -d, -f1 | trim | uniq_join)"
    f_driver="$(printf '%s\n' "$q" | cut -d, -f2 | trim | uniq_join)"
    f_vbios="$(printf '%s\n' "$q" | cut -d, -f3 | trim | uniq_join)"
    f_inforom="$(printf '%s\n' "$q" | cut -d, -f4 | trim | uniq_join)"
  else f_driver="nvidia-smi failed"; fi
fi

# Fabric Manager (NVSwitch boxes). Older releases share the driver's version number; newer ones have their own.
f_fm="n/a"
if have nv-fabricmanager; then
  f_fm="$(T nv-fabricmanager --version | grep -oE '[0-9]+\.[0-9]+(\.[0-9]+)?' | head -1)"; f_fm="${f_fm:-unknown}"
fi
if [ "$f_fm" = n/a ] && have dpkg-query; then
  v="$(dpkg-query -W -f='${Version}\n' 'nvidia-fabricmanager*' 2>/dev/null | grep -oE '^[0-9]+\.[0-9]+(\.[0-9]+)?' | head -1)"; [ -n "$v" ] && f_fm="$v"
fi
f_fm_state="n/a"
if [ "$f_fm" != n/a ] && have systemctl; then
  f_fm_state="$(T systemctl is-active nvidia-fabricmanager)"; f_fm_state="${f_fm_state:-unknown}"
fi

# InfiniBand / RDMA adapters (ConnectX): firmware straight from /sys, no vendor tools needed.
f_hca_fw="$(cat /sys/class/infiniband/*/fw_ver 2>/dev/null | uniq_join)"; f_hca_fw="${f_hca_fw:-n/a}"
f_hca="$(cat /sys/class/infiniband/*/hca_type 2>/dev/null | uniq_join)"; f_hca="${f_hca:-n/a}"
f_ofed="n/a"; have ofed_info && f_ofed="$(T ofed_info -s | tr -d ':')"

# Physical Ethernet NICs (skips virtual ones): driver and firmware from ethtool.
f_nic_fw="n/a"
if have ethtool; then
  nf="$(for d in /sys/class/net/*; do [ -e "$d/device" ] || continue; T ethtool -i "${d##*/}" | awk -F': *' '/^firmware-version/{print $2}'; done | uniq_join)"
  [ -n "$nf" ] && f_nic_fw="$nf"
fi

# NVMe drives: model and firmware from /sys.
f_nvme_fw="$(cat /sys/class/nvme/nvme*/firmware_rev 2>/dev/null | trim | uniq_join)"; f_nvme_fw="${f_nvme_fw:-n/a}"

out='{"host":"'"$(printf '%s' "$f_host" | esc)"'"'
for k in virt model bios bios_date bmc cpu microcode os kernel gpu gpus driver vbios inforom fm fm_state hca hca_fw ofed nic_fw nvme_fw; do
  v="f_$k"; out="$out,\"$k\":\"$(printf '%s' "${!v}" | esc)\""
done
printf '%s,"collected":"%s"}\n' "$out" "$(date -u +%Y-%m-%dT%H:%MZ)"
