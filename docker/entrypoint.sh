#!/bin/sh
# Runs as root only long enough to make /data writable for the `node` user,
# e.g. a volume created by an older image that ran as root. Then drops privileges.
set -e
if [ "$(id -u)" = "0" ]; then
  mkdir -p /data
  chown -R node:node /data
  exec setpriv --reuid=node --regid=node --init-groups "$@"
fi
exec "$@"
