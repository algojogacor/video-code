#!/usr/bin/env bash
# Fallback otomatis (keputusan Arya 26 Des 22.55 WIB): kalau push GitHub
# tidak memungkinkan / butuh approval, JANGAN minta Arya allow apa pun.
# Kode tetap aman di VM (~/workspace/video-code) dan dicadangkan ke forfh
# ~/video-code-backup/ lewat ssh/rsync yang sudah terhubung, tanpa approval.
# Push GitHub boleh dicoba lagi nanti oleh cron bila tanpa kartu approval.
set -u
SRC="${VC_BASE:-/home/hatch/workspace/video-code}"
DEST="forfh:video-code-backup/"
mkdir -p "$SRC/logs"
ts() { TZ=Asia/Jakarta date '+%Y-%m-%d %H:%M:%S WIB'; }
if rsync -az --timeout=120 \
    -e "ssh -F /home/hatch/.ssh/config -o BatchMode=yes -o ConnectTimeout=15" \
    --exclude 'logs/' --exclude '__pycache__/' --exclude '*.pyc' \
    "$SRC/" "$DEST" >>"$SRC/logs/backup-forfh.log" 2>&1; then
  echo "$(ts) backup forfh OK -> ~/video-code-backup/" | tee -a "$SRC/logs/backup-forfh.log"
  exit 0
else
  echo "$(ts) backup forfh GAGAL (kode tetap aman di VM $SRC)" | tee -a "$SRC/logs/backup-forfh.log"
  exit 1
fi
