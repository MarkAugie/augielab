// Interview Drill question bank (served only by /api/drill after the password check).
// Generic GPU-cloud support questions and the key points a strong answer covers. Public knowledge only.
// Keep it generic: this file is in a public repo. Personal facts go in the DRILL_PROFILE secret or in
// each user's own "My notes" box, saved only in that browser.
export const BANK = [
  // ---------- Your story ----------
  { id: 's1', cat: 'story', q: 'Walk me through your background.',
    pts: ['60 to 90 seconds, in time order, ending at why this job', 'Years of hands-on Linux and GPU server work (build, deploy, fix)', 'Working with the people who use the hardware (researchers, customers)', 'Recent GPU / AI cluster hardware support', 'Ends with a clear link to this support role'] },
  { id: 's2', cat: 'story', q: 'Why do you want this job, and why a support role now?',
    pts: ['Likes hands-on troubleshooting: find it, fix it or escalate it', 'GPU systems are where he wants to work', 'A support role uses what he has done for years (lab support, customer-facing work)', 'A positive reason for the move, not a complaint about the current job', 'Shows interest in the company and its customers'] },
  { id: 's3', cat: 'story', q: 'Tell me about your home lab and the website on your résumé.',
    pts: ['What runs at home (GPU workstation, local models, Docker)', 'The site: browser apps on Cloudflare Pages, auto-deployed from GitHub', 'Honest about AI help: he directs an AI coding assistant, decides, tests and ships', 'Names one or two support-related tools (triage practice, log helper)', 'Ties it back to learning and to the job'] },
  { id: 's4', cat: 'story', q: 'Tell me about a hardware failure you fixed, start to finish.',
    pts: ['Uses the order: symptom, checks, evidence, fix, verify, write-up', 'Names real commands or logs that pointed at the part', 'Says who he worked with (vendor RMA, teammates, users)', 'How he proved it was fixed before handing the system back', 'What he documented or changed afterwards'] },
  { id: 's5', cat: 'story', q: 'Tell me about a ticket you could not solve. What did you do?',
    pts: ['Picks a real example and stays calm about it', 'What he checked first and what he ruled out', 'Escalated cleanly with notes: what he saw, what he tried, logs attached', 'Kept the customer updated while waiting', 'What he learned or documented'] },
  { id: 's6', cat: 'story', q: 'Tell me about a difficult customer or researcher.',
    pts: ['Situation in one or two sentences', 'Listened first, found out what they actually needed', 'Stayed calm, explained in plain words, no blame', 'What he did to fix or work around it', 'Result, and the relationship afterwards'] },
  { id: 's7', cat: 'story', q: 'Tell me about a document you wrote: a BKM, how-to or root-cause write-up.',
    pts: ['What problem it covered and who it was for', 'What was in it: steps, commands, checks, when to escalate', 'Kept it short and tested the steps', 'How it helped (fewer repeat tickets, faster fixes, new people trained)', 'Keeps docs updated when things change'] },
  { id: 's8', cat: 'story', q: 'This job may be on an afternoon or evening shift with a remote team. How do you feel about that?',
    pts: ['Clear yes, with a short reason', 'Has worked off-hours or on-call before', 'Good at written handoffs: notes so the next shift can pick up', 'Comfortable with remote tools: chat, tickets, video', 'Asks a smart question back (handoff process, team size)'] },
  { id: 's9', cat: 'story', q: 'How do you use AI tools in your work?',
    pts: ['Honest and specific: what he uses them for', 'Checks the output, never trusts it blindly', 'Example: draft a script, summarize logs, build a practice tool', 'Never pastes customer or private data into public tools', 'Sees it as a skill that makes support faster'] },
  { id: 's10', cat: 'story', q: 'What questions do you have for me?',
    pts: ['Has two or three real questions ready', 'About the team: size, shifts, how escalation works', 'About success: what a great first 90 days looks like', 'About the tools: ticket system, monitoring, runbooks', 'Not about pay or time off in this round'] },

  // ---------- GPU triage ----------
  { id: 'g1', cat: 'gpu', q: 'A customer says one GPU is missing from nvidia-smi. What do you do?',
    pts: ['nvidia-smi -L: count the GPUs against the expected 8', 'sudo dmesg -T | grep -i xid: look for Xid errors (79 = fell off the bus)', 'lspci | grep -i nvidia: does PCIe still see the card?', 'BMC event log (ipmitool sel elist or Redfish): power, thermal, PCIe events', 'Drain the node, reboot or power-cycle; still missing = hardware ticket / RMA', 'Tell the customer and move their work to a healthy node'] },
  { id: 'g2', cat: 'gpu', q: 'What is an Xid error? Which ones matter most?',
    pts: ['An NVIDIA driver error message in the kernel log (dmesg)', 'Some point at the application: 13, 31, 43', 'Memory: 48 double-bit ECC, 63/64 row remapping, 94 contained / 95 uncontained ECC', '79: GPU has fallen off the bus (hardware or PCIe)', '74: NVLink error', 'Look at what came before and after, and whether it repeats'] },
  { id: 'g3', cat: 'gpu', q: 'nvidia-smi shows uncorrectable ECC errors on one GPU. What now?',
    pts: ['nvidia-smi -q -d ECC: volatile vs aggregate, uncorrectable count', 'nvidia-smi -q -d ROW_REMAPPER: remap pending or failed', 'Pending remap: drain and reset the GPU or reboot to apply it', 'Remap failure or repeated errors: hardware ticket / RMA', 'The customer\'s job on that GPU should be restarted elsewhere'] },
  { id: 'g4', cat: 'gpu', q: 'A customer says "PyTorch can\'t see my GPU." Walk through it.',
    pts: ['nvidia-smi on the host: does the driver see the GPUs?', 'Inside the container: was it started with GPU access (--gpus all / NVIDIA runtime)?', 'python -c "import torch; print(torch.cuda.is_available())"', 'Version match: PyTorch CUDA build vs driver version (driver must be new enough)', 'CUDA_VISIBLE_DEVICES set to nothing or wrong', 'Usually customer or software side, not hardware: explain kindly'] },
  { id: 'g5', cat: 'gpu', q: 'A training job runs slower than usual on one node. How do you check for throttling?',
    pts: ['nvidia-smi -q -d PERFORMANCE: clock throttle reasons (thermal, power, slowdown)', 'nvidia-smi -q -d TEMPERATURE,POWER: temps and power draw', 'Compare to a healthy node running the same thing', 'Check fans and inlet temps in the BMC', 'dcgmi diag for a deeper health check', 'If hardware: drain and open a hardware ticket'] },
  { id: 'g6', cat: 'gpu', q: 'On an 8-GPU HGX node, what is NVLink / NVSwitch and the fabric manager?',
    pts: ['NVLink: fast GPU-to-GPU links; NVSwitch connects all 8 GPUs', 'nvidia-fabricmanager service must be running on HGX systems', 'If it\'s down, CUDA jobs fail to start or see errors', 'nvidia-smi topo -m shows how GPUs connect', 'nvidia-smi nvlink -s / -e shows link state and errors', 'Xid 74 points at NVLink problems'] },
  { id: 'g7', cat: 'gpu', q: 'What does DCGM do, and when would you use dcgmi diag?',
    pts: ['NVIDIA Data Center GPU Manager: health, monitoring, diagnostics', 'dcgmi diag -r 1 quick, -r 2 medium, -r 3 long', 'Use it before giving a node back, or when a GPU is suspected bad', 'Results give evidence for an RMA', 'Longer levels take the GPU out of use while they run'] },

  // ---------- Out-of-band / BMC ----------
  { id: 'b1', cat: 'bmc', q: 'A node won\'t answer SSH. What do you do?',
    pts: ['Ping and check whether it\'s the node or the network', 'Log in to the BMC (out-of-band, its own network port)', 'Power state and event log: ipmitool chassis status, ipmitool sel elist', 'Serial-over-LAN or the BMC web console to see the screen', 'Power-cycle only after checking it\'s safe (customer work drained)', 'Document what you saw before the reboot'] },
  { id: 'b2', cat: 'bmc', q: 'What is the difference between IPMI and Redfish?',
    pts: ['Both talk to the BMC for out-of-band management', 'IPMI: older, binary protocol, ipmitool', 'Redfish: newer, REST API over HTTPS with JSON', 'Redfish is easier to script (curl, Python) and more secure', 'Common jobs: power, sensors, event logs, firmware inventory and updates'] },
  { id: 'b3', cat: 'bmc', q: 'How do you do BIOS and firmware updates safely?',
    pts: ['Check the vendor release notes and the right order (BMC, BIOS, NIC, GPU)', 'Drain the node first: no customer work on it', 'Record current versions before you start', 'One node first, verify, then roll out in batches', 'Never cut power during a flash; have a rollback plan', 'Verify versions and run a health check after'] },
  { id: 'b4', cat: 'bmc', q: 'How do you tell a hardware fault from an OS or software fault?',
    pts: ['Hardware signs: BMC event log entries, Xid 79/48/95, MCE errors, PCIe AER errors', 'Does it follow the part? Same GPU or slot every time', 'Software signs: started after a driver, kernel or image change; many nodes at once', 'Check journalctl / dmesg around the time it happened', 'Test on a known-good node or swap parts to prove it'] },

  // ---------- Network / InfiniBand ----------
  { id: 'n1', cat: 'net', q: 'A multi-node training job is much slower than it should be. Where do you look?',
    pts: ['Is it one node or all of them? Find the slow one', 'ibstat / ibv_devinfo: link state Active, expected rate', 'Port error counters (perfquery or ibqueryerrors): symbol and link errors', 'Run NCCL with NCCL_DEBUG=INFO: is it using InfiniBand or falling back to TCP?', 'nccl-tests all_reduce_perf to measure bandwidth node to node', 'Drain a node with a bad link; cable or switch port ticket'] },
  { id: 'n2', cat: 'net', q: 'What is RDMA and why does it matter for GPU clusters?',
    pts: ['Remote Direct Memory Access: one machine writes into another\'s memory', 'Skips the CPU and the normal network stack: low latency, high bandwidth', 'InfiniBand (or RoCE on Ethernet) carries it', 'GPUDirect RDMA lets the NIC read GPU memory directly', 'NCCL uses it for multi-node training traffic'] },
  { id: 'n3', cat: 'net', q: 'ibstat shows a port as Down or Polling. What does that mean, and what do you do?',
    pts: ['Down / Polling: no link with the switch', 'Check the cable is seated, the transceiver, the switch port', 'Check the subnet manager is running on the fabric', 'Initializing = link up but no subnet manager answer yet', 'Drain the node if it\'s in a multi-node job; open a network ticket'] },
  { id: 'n4', cat: 'net', q: 'What is NCCL?',
    pts: ['NVIDIA Collective Communications Library', 'Moves data between GPUs: all-reduce, all-gather, broadcast', 'Used by PyTorch distributed training', 'Uses NVLink inside a node and InfiniBand between nodes', 'NCCL_DEBUG=INFO shows what transport it picked', 'Timeouts and hangs often point at one bad node or link'] },

  // ---------- Cluster software ----------
  { id: 'c1', cat: 'cluster', q: 'How well do you know Slurm? Show me the basic commands.',
    pts: ['Honest level: user / support level, not the admin who built it', 'sinfo: node states (idle, alloc, drain, down)', 'squeue: who is running what', 'scontrol show node <name>: details and the drain reason', 'scontrol update nodename=<name> state=drain reason="..." to take a node out', 'state=resume to give it back after the fix'] },
  { id: 'c2', cat: 'cluster', q: 'How deep is your Kubernetes experience, and how do GPUs show up in it?',
    pts: ['Honest level: basic, hardware side of the clusters', 'kubectl get nodes, kubectl describe node', 'GPUs appear as nvidia.com/gpu resources through the NVIDIA device plugin', 'A pod asks for GPUs in its resource limits', 'Cordon / drain a node before hardware work', 'Knows where to look and who to ask'] },
  { id: 'c3', cat: 'cluster', q: 'A customer\'s instance disk is full. What do you check and tell them?',
    pts: ['df -h to see which filesystem is full', 'du -sh to find the big folders (checkpoints, caches, logs)', 'Common culprits: model checkpoints, pip/HF caches, container images', 'It\'s their data: suggest, don\'t delete', 'Point them to bigger or attached storage if they need it'] },
  { id: 'c4', cat: 'cluster', q: 'After a kernel update, nvidia-smi says it can\'t talk to the driver. Why, and how do you fix it?',
    pts: ['The NVIDIA kernel module wasn\'t built for the new kernel', 'Check: uname -r, dkms status, lsmod | grep nvidia', 'Rebuild with DKMS or reinstall the driver for that kernel', 'Or boot back to the old kernel as a quick fix', 'Pin kernel and driver versions in images to avoid it'] },

  // ---------- Customers ----------
  { id: 'u1', cat: 'cust', q: 'A customer\'s 3-day training job died because a GPU failed. What do you tell them?',
    pts: ['Say sorry for the lost time, plainly', 'Explain what failed, in plain words', 'What you did: node drained, hardware ticket opened', 'What they should do: relaunch on a healthy instance, resume from the last checkpoint', 'Credits or refunds: follow policy, don\'t promise on the spot', 'When they\'ll hear back'] },
  { id: 'u2', cat: 'cust', q: 'The customer insists it\'s your hardware, but the logs show their code ran out of memory. How do you handle it?',
    pts: ['Stay calm; don\'t argue about blame', 'Show the evidence: the CUDA out-of-memory error, GPU health checks clean', 'Explain kindly what OOM means and common fixes (smaller batch, mixed precision, gradient checkpointing)', 'Offer to double-check the node if they still have doubts', 'Close with a clear next step'] },
  { id: 'u3', cat: 'cust', q: 'When do you escalate a ticket instead of solving it yourself?',
    pts: ['Hardware that needs a part, RMA or a datacenter hand', 'Outages or problems on many nodes at once', 'Anything security-related, or billing and account changes', 'When you\'ve hit the end of your runbook or a time limit', 'Escalate with notes: what you saw, what you tried, logs', 'Keep the customer updated while it\'s escalated'] },
  { id: 'u4', cat: 'cust', q: 'You don\'t know the answer to a customer\'s question. What do you say?',
    pts: ['Honest: "I haven\'t seen that exact one. Let me find out."', 'Give a time when you\'ll get back to them', 'Check docs, runbooks, a teammate', 'Follow up on time, even if it\'s only a progress update', 'Write it down so the next person knows'] },
  // Billing & accounts: support usually doesn't own these. The skill is to recognize, route and set expectations.
  { id: 'a1', cat: 'acct', q: 'A customer opens a ticket asking why they were charged twice this month. Your team doesn\'t handle billing. What do you do?',
    pts: ['Acknowledge it and take it seriously; don\'t brush them off with "not my team"', 'Don\'t guess at the cause and don\'t promise a refund', 'Route it to the billing team the official way, with the details they need: account, invoice numbers or dates, amounts, screenshots', 'Tell the customer who has it now and roughly when to expect an answer', 'Confirm the hand-off was picked up, and follow up if it stalls'] },
  { id: 'a2', cat: 'acct', q: 'A customer\'s instances were stopped and they got a suspension notice. They\'re upset and ask whether their data is safe. What do you do?',
    pts: ['Stay calm and acknowledge how serious it is for them', 'Look at what you can see (the notice, the account status) without guessing the reason', 'Don\'t reinstate the account or promise anything yourself; escalate quickly to the team that owns suspensions', 'Answer the data question only from written policy, or say you\'ll find out; never guess whether data is kept or deleted', 'Don\'t assume the reason (payment, policy, security); give clear next steps once the owning team confirms it, and a time to expect an update; note everything in the ticket'] },
  { id: 'a3', cat: 'acct', q: 'While you\'re fixing a GPU fault, the customer asks for a credit for the downtime. What do you say?',
    pts: ['Acknowledge the impact on their work', 'Be clear that you can\'t approve credits, but you\'ll pass the request to the team that can', 'Write down exactly what they need: start and end times, the node or instance, the cause', 'Keep working the technical problem; the credit request doesn\'t pause the fix', 'Tell them who will follow up about the credit'] },
  { id: 'a4', cat: 'acct', q: 'Someone emails asking you to add a new user to an account and change its payment method. How do you handle it?',
    pts: ['Don\'t act on an email or chat claim of who someone is', 'Changes like this go through the account\'s own verified channel (the logged-in console, or a request from the account owner or admin)', 'Don\'t share account or billing details with anyone you haven\'t verified', 'Route it to the accounts or billing team if it\'s theirs to do', 'Know that this is a common social-engineering trick, and flag it if it looks like one'] },

  { id: 'c5', cat: 'cluster', q: 'Researchers need a 140 GB AI model on a network that is kept separate from where the model is stored. How do you handle it?',
    pts: ['Don\'t join the two networks, even briefly (no VM or host on both)', 'If the model is public: download it straight to the side that needs it (e.g. Hugging Face)', 'If the data only exists inside: use the approved transfer path (transfer server or process the security team signs off on)', 'Verify the copy with checksums (sha256sum -c)', 'Keep big models on shared NAS storage and mount them, instead of copying them into every VM'] },
  { id: 'c6', cat: 'cluster', q: 'You moved VMs from VMware to Proxmox. What usually goes wrong, and how do you fix it?',
    pts: ['Windows blue-screens (INACCESSIBLE_BOOT_DEVICE): boot from SATA, install virtio-win drivers, then switch to VirtIO SCSI', 'Linux loses network: the card name changes (ens192 to ens18), fix netplan or ifcfg', 'OVF import doesn\'t bring the network card: add net0 with the right bridge and VLAN', 'Install the QEMU guest agent (replaces VMware Tools)', 'Move one test VM first, keep the VMware copy until the owner confirms'] },

  // ---------- Linux break-fix (live SSH) ----------
  // Hands-on style: "you're SSH'd into a broken Ubuntu GPU node, say each command and what you're looking for".
  { id: 'f1', cat: 'fix', q: 'You SSH into a broken Ubuntu GPU node for a ticket. What do you do in the first 60 seconds, before you change anything?',
    pts: ['Says it out loud: look before touching; read the ticket again', 'Right node? hostname and the instance ID match the ticket; w shows who else is logged in', 'Start tmux so a dropped SSH session doesn\'t lose the work', 'Quick read-only look: uptime, df -h, free -h, systemctl --failed, nvidia-smi', 'Recent errors: journalctl -p err -b --no-pager | tail, sudo dmesg -T | tail (Xids)', 'Then the layer walk toward the symptom, one change at a time', 'Notes as he goes, for the ticket'] },
  { id: 'f2', cat: 'fix', q: 'A job died with "No space left on device", but df -h shows the disk has free space. What\'s going on?',
    pts: ['Out of inodes: df -i shows IUse% at 100% (usually millions of small files: caches, temp, logs)', 'Shared memory full: df -h /dev/shm (and /tmp); in Docker a small --shm-size breaks PyTorch data loaders', 'The job may write to another mount: df -h on the job\'s own path', 'Find the inodes: start with the likely folders, du --inodes -x <dir> | sort -n | tail (a full / scan is heavy on a busy node)', 'It\'s customer data: show them, don\'t delete it yourself', 'Re-run the check to prove it\'s fixed'] },
  { id: 'f3', cat: 'fix', q: 'df -h says the root disk is 100% full, but du can\'t find where the space went. Why, and how do you fix it?',
    pts: ['Run du as root and on one filesystem: sudo du -xh / --max-depth=1 | sort -h', 'Cause 1: a deleted file still held open by a process: sudo lsof +L1', 'The space comes back when that process closes the file or restarts (ask before restarting a customer process)', 'Truncating through /proc/<pid>/fd/<n>: for a log file only, and ask first; never for a data file still being written', 'Cause 2: files hidden under a mount point (written before something was mounted on top)', 'Check df -h again afterwards'] },
  { id: 'f4', cat: 'fix', q: 'A systemd service won\'t start. Walk through how you find and fix it.',
    pts: ['systemctl status <service>: state and the last log lines', 'journalctl -u <service> -n 50 --no-pager: the real error', 'Read the unit: systemctl cat <service> (ExecStart path, typos, user, working dir)', 'Fix the config, or use sudo systemctl edit <service> for an override instead of editing the packaged unit', 'sudo systemctl daemon-reload after unit changes; sudo systemctl reset-failed <service> if it hit the start limit', 'sudo systemctl restart <service>, then status again; enable it if it should start at boot'] },
  { id: 'f5', cat: 'fix', q: 'ping 8.8.8.8 works but ping google.com fails, and pip install times out. What\'s wrong and how do you check?',
    pts: ['Network is up, name resolution (DNS) is broken', 'cat /etc/resolv.conf: what nameserver is set (127.0.0.53 = systemd-resolved stub)', 'ls -l /etc/resolv.conf: normally a link to systemd-resolved\'s file; a replaced or broken file is a common cause', 'systemctl is-active systemd-resolved; resolvectl status: the network\'s DNS servers (a DNS= line in resolved.conf adds servers, it doesn\'t replace them)', 'Test: getent hosts google.com (always installed, same path pip uses), or resolvectl query / dig', 'Fix: resolver stopped → sudo systemctl enable --now systemd-resolved; file replaced → back it up (cp -a), then sudo ln -sf /run/systemd/resolve/stub-resolv.conf /etc/resolv.conf; re-test'] },
  { id: 'f6', cat: 'fix', q: 'A customer\'s web service (for example Jupyter on port 8888) is running, but they can\'t reach it from outside. What do you check?',
    pts: ['Is it running: systemctl status or ps', 'Is it listening and on which address: sudo ss -tlnp | grep 8888', '127.0.0.1 = local only; 0.0.0.0 or the public IP = reachable', 'Firewall: sudo ufw status; if ufw is off, sudo iptables -L -n; and the cloud firewall / security rules', 'Test from the node (curl -I localhost:8888) and from outside (nc -vz <ip> 8888)', 'Often the safer answer is an SSH tunnel, not opening the port to the world'] },
  { id: 'f7', cat: 'fix', q: 'nvidia-smi shows most of a GPU\'s memory in use, but the customer says nothing is running. What do you do?',
    pts: ['sudo nvidia-smi: look at the Processes list for the PID (inside a container you can\'t see other processes)', 'nvidia-smi --query-compute-apps=pid,used_memory --format=csv, then ps -fp <PID>', 'Usually a leftover: a crashed job\'s orphaned worker, a Jupyter kernel still open', 'No PID shown: sudo fuser -v /dev/nvidia* to find who holds the device', 'Ask the customer before killing anything; kill <PID> (kill -9 only if it won\'t stop); check memory is freed', 'Still stuck with nothing holding it: GPU reset or reboot, after draining'] },
  { id: 'f8', cat: 'fix', q: 'A user gets "permission denied while trying to connect to the Docker daemon socket". How do you fix it?',
    pts: ['Is Docker running: sudo systemctl status docker', 'Socket owner and group: ls -l /var/run/docker.sock (root:docker)', 'Is the user in the docker group: id <user> (your own groups output can be stale)', 'Add them: sudo usermod -aG docker <user>; they must log out and back in (or newgrp docker)', 'Never chmod 666 the socket', 'The docker group is root-equivalent, so add only who needs it'] },
  { id: 'f9', cat: 'fix', q: 'After an update, nvidia-smi says "couldn\'t communicate with the NVIDIA driver". What are your checks?',
    pts: ['uname -r: which kernel is running', 'lsmod | grep nvidia: is the module loaded?', 'dkms status: was the module built for this kernel?', 'Headers for this kernel? dpkg -l | grep linux-headers-$(uname -r); install them, then DKMS can build', 'sudo dmesg -T | grep -i nvidia: load errors (version mismatch, Secure Boot)', 'Fix: rebuild with DKMS / reinstall the matching driver, or boot the previous kernel', 'Verify with nvidia-smi and a quick CUDA test'] },
  { id: 'f10', cat: 'fix', q: 'You find a fix online, or an AI tool suggests a command. How do you decide whether to run it on a customer\'s node?',
    pts: ['Read it and say what it does before running it', 'Read-only commands first; check the evidence matches the suggestion', 'Be careful with anything that deletes, reboots, reinstalls, or changes firewall or network', 'Know how to undo it before you run it; back up a config first (cp file file.bak)', 'Check it against official docs or the runbook', 'Don\'t paste customer data, host names or secrets into outside tools; scrub first', 'One change at a time, then re-test'] },
  { id: 'f11', cat: 'fix', q: 'You\'ve worked a ticket as far as you can and need to hand it to the next escalation team. What goes in your hand-off?',
    pts: ['What I checked: the commands, in order', 'What I found: the exact output or log line, with timestamps', 'What I ruled out, and how', 'What I changed on the node, and anything I left in place', 'What I think it is and why I\'m handing it over', 'Node / instance ID, customer impact, whether the node is drained', 'What I\'ve told the customer and when they expect an update'] },
  { id: 'f12', cat: 'fix', q: 'You fixed the problem. How do you prove it, and what do you write in the ticket?',
    pts: ['Re-run the exact check that failed before and show it passes now', 'Check nothing else broke: service status, GPUs, disk, network', 'Ask the customer to confirm with their own workload', 'Clean up: test files, .bak copies you no longer need, your tmux session', 'Ticket note: symptom, cause, fix, evidence, how verified', 'Anything to prevent a repeat (monitoring, doc, runbook update)'] },

  // ---------- Benchmarking ----------
  { id: 'p1', cat: 'perf', q: 'How would you prove a customer\'s GPU is slower than it should be?',
    pts: ['Same test on the suspect node and on a known-good node', 'A standard test, not their whole app: nccl-tests, a matrix-multiply / GEMM test, dcgmi diag', 'Check clocks, power and throttle reasons during the test', 'Run it several times; look at the spread, not one number', 'Write down versions: driver, CUDA, image', 'Numbers decide: hardware ticket, or explain it\'s their workload'] },
  { id: 'p2', cat: 'perf', q: 'What makes a benchmark result trustworthy?',
    pts: ['Same settings every run, written down', 'Warm-up runs before measuring', 'Several runs; report the middle and the spread', 'Compare against a baseline or published numbers', 'One change at a time', 'Can someone else repeat it from your notes?'] },
];

export const CATS = {
  story: 'Your story', gpu: 'GPU triage', fix: 'Linux break-fix (SSH)', bmc: 'BMC & firmware', net: 'Network & InfiniBand',
  cluster: 'Slurm, Kubernetes, Linux', cust: 'Customers', acct: 'Billing & accounts', perf: 'Benchmarking',
};

// The "safety nets" shown on the home screen.
export const NETS = [
  ['Layer walk', 'user, OS, driver, GPU, PCIe/NVLink, network, BMC/power.'],
  ['Story order', 'symptom, checks, evidence, fix, verify, write-up.'],
  ["Don't know", '"I haven\'t done that exact thing. Here\'s how I\'d find out…"'],
  ['Buy time', '"Let me think out loud for a second."'],
];
