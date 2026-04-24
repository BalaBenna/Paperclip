#!/bin/sh
set -e

# Capture runtime UID/GID from environment variables, defaulting to 1000
PUID=${USER_UID:-1000}
PGID=${USER_GID:-1000}

# Adjust the node user's UID/GID if they differ from the runtime request
# and fix volume ownership only when a remap is needed
changed=0

if [ "$(id -u node)" -ne "$PUID" ]; then
    echo "Updating node UID to $PUID"
    usermod -o -u "$PUID" node
    changed=1
fi

if [ "$(id -g node)" -ne "$PGID" ]; then
    echo "Updating node GID to $PGID"
    groupmod -o -g "$PGID" node
    usermod -g "$PGID" node
    changed=1
fi

if [ "$changed" = "1" ]; then
    chown -R node:node /paperclip
fi

# Create required instance directories
mkdir -p /paperclip/instances/default/data/backups 2>/dev/null || true
mkdir -p /paperclip/instances/default/data/storage 2>/dev/null || true
mkdir -p /paperclip/instances/default/logs 2>/dev/null || true
mkdir -p /paperclip/instances/default/secrets 2>/dev/null || true
mkdir -p /paperclip/instances/default/workspaces 2>/dev/null || true
mkdir -p /paperclip/instances/default/projects 2>/dev/null || true

# Ensure node user owns all directories and files with proper permissions
chown -R node:node /paperclip/instances 2>/dev/null || true
chmod -R u+rwX,g+rX,o-rwx /paperclip/instances 2>/dev/null || true

# Fix permissions for gemini credentials directory if it exists
if [ -d /paperclip/.gemini ]; then
    find /paperclip/.gemini -exec chown node:node {} + 2>/dev/null || true
    find /paperclip/.gemini -exec chmod u+rwX {} + 2>/dev/null || true
fi

# Background loop: re-apply .gemini ownership every 5 s so that credentials
# written by root (e.g. `gemini auth login` via `docker exec`) are readable
# by the node user without requiring a manual chown or container restart.
(while true; do
    sleep 5
    if [ -d /paperclip/.gemini ]; then
        find /paperclip/.gemini ! -user node -exec chown node:node {} + 2>/dev/null || true
    fi
done) &

exec gosu node "$@"
