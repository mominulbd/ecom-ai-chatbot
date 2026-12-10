#!/usr/bin/env bash
# =============================================================================
# Ecom AI Chat — one-time VPS bootstrap for Ubuntu 24.04 LTS. Run as root on a fresh server:
#
#   curl -fsSL https://raw.githubusercontent.com/<owner>/<repo>/main/scripts/vps-bootstrap.sh -o bootstrap.sh
#   DEPLOY_SSH_PUBKEY="ssh-ed25519 AAAA... github-actions-deploy" bash bootstrap.sh
#
# What it does (idempotent, safe to re-run):
#   - apt upgrade + base packages; Docker Engine + compose/buildx plugins from Docker's apt repository
#   - Docker daemon defaults: log rotation, live-restore
#   - "deploy" user (docker group, SSH key auth only) that GitHub Actions connects as
#   - SSH hardening (no passwords, no root password login), ufw (SSH, 80, 443 tcp/udp), fail2ban for sshd
#   - unattended security upgrades, swap file, kernel tweaks for Redis/Postgres
#   - /opt/ecom-ai-chat owned by the deploy user
#
# Environment (all optional except a public key, which falls back to root's authorized_keys):
#   DEPLOY_USER=deploy  DEPLOY_SSH_PUBKEY="ssh-ed25519 ..."  SSH_PORT=22  APP_DIR=/opt/ecom-ai-chat
#   SWAP_SIZE=4G  AUTO_REBOOT=false  AUTO_REBOOT_TIME=04:00  DISABLE_ROOT_LOGIN=false
# =============================================================================
set -Eeuo pipefail

DEPLOY_USER="${DEPLOY_USER:-deploy}"
DEPLOY_SSH_PUBKEY="${DEPLOY_SSH_PUBKEY:-}"
SSH_PORT="${SSH_PORT:-22}"
APP_DIR="${APP_DIR:-/opt/ecom-ai-chat}"
SWAP_SIZE="${SWAP_SIZE:-4G}"
AUTO_REBOOT="${AUTO_REBOOT:-false}"
AUTO_REBOOT_TIME="${AUTO_REBOOT_TIME:-04:00}"
DISABLE_ROOT_LOGIN="${DISABLE_ROOT_LOGIN:-false}"

log() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
die() { printf '\033[1;31mERROR\033[0m %s\n' "$*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || die "run as root (sudo -i)"
# shellcheck disable=SC1091
. /etc/os-release
[[ "${ID:-}" == "ubuntu" ]] || die "this script targets Ubuntu (found ${ID:-unknown})"
[[ "${VERSION_ID:-}" == "24.04" ]] || log "warning: tested on Ubuntu 24.04, found ${VERSION_ID:-unknown}"
[[ "$SSH_PORT" =~ ^[0-9]+$ ]] || die "SSH_PORT must be a number"

export DEBIAN_FRONTEND=noninteractive

############################ packages ############################
log "updating packages"
apt-get update -y
apt-get -o Dpkg::Options::="--force-confold" upgrade -y
apt-get install -y --no-install-recommends \
  ca-certificates curl gnupg jq ufw fail2ban unattended-upgrades apt-listchanges \
  util-linux cron logrotate htop ncdu rsync

############################ docker ############################
if ! command -v docker >/dev/null || ! docker compose version >/dev/null 2>&1; then
  log "installing Docker Engine + compose plugin"
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable" \
    >/etc/apt/sources.list.d/docker.list
  apt-get update -y
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
else
  log "Docker already installed: $(docker --version)"
fi

log "configuring Docker daemon"
mkdir -p /etc/docker
cat >/etc/docker/daemon.json <<'JSON'
{
  "log-driver": "json-file",
  "log-opts": { "max-size": "20m", "max-file": "5" },
  "live-restore": true
}
JSON
systemctl enable docker containerd >/dev/null
systemctl restart docker

############################ deploy user ############################
if ! id "$DEPLOY_USER" >/dev/null 2>&1; then
  log "creating user $DEPLOY_USER"
  adduser --disabled-password --gecos "Ecom AI Chat deploy" "$DEPLOY_USER"
fi
usermod -aG docker "$DEPLOY_USER"

home_dir="$(getent passwd "$DEPLOY_USER" | cut -d: -f6)"
install -d -m 700 -o "$DEPLOY_USER" -g "$DEPLOY_USER" "$home_dir/.ssh"
auth_keys="$home_dir/.ssh/authorized_keys"
touch "$auth_keys"
if [[ -n "$DEPLOY_SSH_PUBKEY" ]]; then
  grep -qxF "$DEPLOY_SSH_PUBKEY" "$auth_keys" || echo "$DEPLOY_SSH_PUBKEY" >>"$auth_keys"
elif [[ -s /root/.ssh/authorized_keys ]]; then
  log "no DEPLOY_SSH_PUBKEY given; copying root's authorized_keys to $DEPLOY_USER"
  while IFS= read -r k; do [[ -z "$k" ]] || grep -qxF "$k" "$auth_keys" || echo "$k" >>"$auth_keys"; done </root/.ssh/authorized_keys
fi
chown "$DEPLOY_USER:$DEPLOY_USER" "$auth_keys"
chmod 600 "$auth_keys"
[[ -s "$auth_keys" ]] || die "no SSH key for $DEPLOY_USER; set DEPLOY_SSH_PUBKEY and re-run (refusing to disable password login)"

############################ ssh ############################
log "hardening sshd"
root_login="prohibit-password"
[[ "$DISABLE_ROOT_LOGIN" == "true" ]] && root_login="no"
cat >/etc/ssh/sshd_config.d/99-ecom-ai-chat.conf <<EOF
Port ${SSH_PORT}
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin ${root_login}
PubkeyAuthentication yes
MaxAuthTries 4
LoginGraceTime 30
X11Forwarding no
AllowAgentForwarding no
ClientAliveInterval 300
ClientAliveCountMax 2
EOF
sshd -t
# Ubuntu 24.04 uses socket activation for ssh; a custom port needs the socket reloaded too.
systemctl daemon-reload
systemctl restart ssh.socket 2>/dev/null || true
systemctl restart ssh 2>/dev/null || systemctl restart sshd

############################ firewall ############################
log "configuring ufw (ssh ${SSH_PORT}, 80, 443)"
ufw --force default deny incoming >/dev/null
ufw --force default allow outgoing >/dev/null
ufw limit "${SSH_PORT}/tcp" comment 'ssh' >/dev/null
ufw allow 80/tcp comment 'http (acme + redirect)' >/dev/null
ufw allow 443/tcp comment 'https' >/dev/null
ufw allow 443/udp comment 'http3' >/dev/null
ufw --force enable >/dev/null
# Note: ports published by Docker bypass ufw. Only caddy publishes ports (80/443) in docker-compose.prod.yml.

log "configuring fail2ban"
cat >/etc/fail2ban/jail.d/ecom-ai-chat.local <<EOF
[DEFAULT]
bantime = 1h
findtime = 10m
maxretry = 5
backend = systemd

[sshd]
enabled = true
port = ${SSH_PORT}
EOF
systemctl enable fail2ban >/dev/null
systemctl restart fail2ban

############################ automatic updates ############################
log "enabling unattended security upgrades"
cat >/etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
EOF
cat >/etc/apt/apt.conf.d/52ecom-unattended-upgrades <<EOF
Unattended-Upgrade::Remove-Unused-Dependencies "true";
Unattended-Upgrade::Automatic-Reboot "${AUTO_REBOOT}";
Unattended-Upgrade::Automatic-Reboot-Time "${AUTO_REBOOT_TIME}";
// Docker is upgraded deliberately (restarts every container), not by unattended-upgrades.
Unattended-Upgrade::Package-Blacklist { "docker-ce"; "docker-ce-cli"; "containerd.io"; };
EOF
systemctl enable unattended-upgrades >/dev/null
systemctl restart unattended-upgrades

############################ swap + kernel ############################
if [[ -z "$(swapon --show=NAME --noheadings)" ]]; then
  log "creating ${SWAP_SIZE} swap file"
  fallocate -l "$SWAP_SIZE" /swapfile || dd if=/dev/zero of=/swapfile bs=1M count="$(( ${SWAP_SIZE%G} * 1024 ))"
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >>/etc/fstab
else
  log "swap already configured"
fi

log "applying sysctl settings"
cat >/etc/sysctl.d/99-ecom-ai-chat.conf <<'EOF'
vm.swappiness = 10
# Redis/Valkey background saves (fork) need overcommit.
vm.overcommit_memory = 1
net.core.somaxconn = 4096
net.ipv4.tcp_max_syn_backlog = 4096
fs.inotify.max_user_watches = 524288
EOF
sysctl --system >/dev/null

# Transparent huge pages off (Redis + Postgres latency).
cat >/etc/systemd/system/disable-thp.service <<'EOF'
[Unit]
Description=Disable Transparent Huge Pages
Before=docker.service

[Service]
Type=oneshot
ExecStart=/bin/sh -c 'echo never > /sys/kernel/mm/transparent_hugepage/enabled; echo never > /sys/kernel/mm/transparent_hugepage/defrag'

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable --now disable-thp.service >/dev/null

timedatectl set-timezone UTC
timedatectl set-ntp true || true

############################ app dir ############################
log "preparing $APP_DIR"
install -d -m 750 -o "$DEPLOY_USER" -g "$DEPLOY_USER" "$APP_DIR"
for d in scripts centrifugo postgres postgres/initdb backups; do
  install -d -m 750 -o "$DEPLOY_USER" -g "$DEPLOY_USER" "$APP_DIR/$d"
done
chmod 700 "$APP_DIR/backups"

cat >/etc/logrotate.d/ecom-ai-chat <<EOF
$APP_DIR/backup.log {
  weekly
  rotate 8
  compress
  missingok
  notifempty
  su $DEPLOY_USER $DEPLOY_USER
}
EOF

ip4="$(curl -fsS -4 --max-time 5 https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')"
log "bootstrap complete"
cat <<EOF

Next steps
  1. DNS: point an A record for your DOMAIN to ${ip4:-<server ip>} (and AAAA if you use IPv6).
  2. GitHub -> Settings -> Environments -> production -> secrets:
       VPS_HOST=${ip4:-<server ip>}  VPS_USER=${DEPLOY_USER}  VPS_PORT=${SSH_PORT}
       VPS_SSH_KEY=<private key matching the public key above>
       VPS_KNOWN_HOSTS=<output of: ssh-keyscan -p ${SSH_PORT} ${ip4:-<server ip>}>
       PROD_ENV_FILE=<filled deploy/env.prod.example>
  3. Push to main (or run the Deploy workflow). Then, once: ssh ${DEPLOY_USER}@${ip4:-<server ip>} '${APP_DIR}/scripts/deploy.sh seed'
  4. Backups: ssh ${DEPLOY_USER}@${ip4:-<server ip>} '${APP_DIR}/scripts/backup-postgres.sh install-cron'

Host key line for VPS_KNOWN_HOSTS:
$(ssh-keyscan -p "$SSH_PORT" localhost 2>/dev/null | sed "s/^localhost/${ip4:-<server ip>}/; s/^\[localhost\]/[${ip4:-<server ip>}]/" | grep -v '^#' || true)
EOF
