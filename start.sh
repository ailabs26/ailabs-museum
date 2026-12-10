#!/usr/bin/env bash

# ==============================================================================
# Aura Museum - Start Script for Backend & Frontend
# Sử dụng:
#   ./start.sh          Khởi chạy gọn, giữ cố định bảng link truy cập trên màn hình
#   ./start.sh --logs   Khởi chạy xong in bảng link rồi theo dõi log trực tiếp
# ==============================================================================

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT_DIR/back-end"
FRONTEND_DIR="$ROOT_DIR/front-end"
LOG_DIR="${TMPDIR:-/tmp}/aura-museum-logs"
BACKEND_LOG="$LOG_DIR/backend.log"
FRONTEND_LOG="$LOG_DIR/frontend.log"

SHOW_LOGS=0
START_TIMEOUT="${START_TIMEOUT:-90}"
if ! [[ "$START_TIMEOUT" =~ ^[0-9]+$ ]]; then
  START_TIMEOUT=90
fi
BACKEND_PID=""
FRONTEND_PID=""
LOG_TAIL_PID=""
CLEANING_UP=0

for arg in "$@"; do
  case "$arg" in
    --logs|-l|-v)
      SHOW_LOGS=1
      ;;
    --help|-h)
      cat <<'EOF'
Sử dụng: ./start.sh [tùy chọn]

Tùy chọn:
  -l, --logs    Theo dõi log trực tiếp sau khi in danh sách liên kết
  -h, --help    Hiển thị hướng dẫn này

Biến môi trường tùy chọn:
  FRONTEND_PORT   Ghi đè cổng Frontend (mặc định đọc từ FRONTEND_ORIGIN hoặc 5173)
  START_TIMEOUT   Thời gian chờ tối đa khi khởi động, tính bằng giây (mặc định: 90)
EOF
      exit 0
      ;;
    *)
      echo "Tùy chọn không hợp lệ: $arg (dùng --help để xem hướng dẫn)" >&2
      exit 1
      ;;
  esac
done

# Màu hiển thị terminal
GREEN='\033[0;32m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BOLD='\033[1m'
DIM='\033[2m'
NC='\033[0m'

read_env_value() {
  local file="$1"
  local key="$2"
  [ -f "$file" ] || return 0
  local line
  line="$(grep -E "^[[:space:]]*${key}=" "$file" 2>/dev/null | tail -n 1 || true)"
  [ -n "$line" ] || return 0
  local val="${line#*=}"
  val="${val%$'\r'}"
  printf '%s' "$val" | sed -E 's/^[[:space:]]+//; s/[[:space:]]+$//; s/^"(.*)"$/\1/; s/^'\''(.*)'\''$/\1/'
}

check_http_ok() {
  local url="$1"
  if command -v curl >/dev/null 2>&1; then
    curl --noproxy '*' -fsS --max-time 2 "$url" >/dev/null 2>&1
    return $?
  fi
  node -e '
    const http = require("node:http");
    const req = http.get(process.argv[1], { timeout: 2000 }, (res) => {
      res.resume();
      process.exit(res.statusCode >= 200 && res.statusCode < 400 ? 0 : 1);
    });
    req.on("error", () => process.exit(1));
    req.on("timeout", () => { req.destroy(); process.exit(1); });
  ' "$url" >/dev/null 2>&1
}

detect_lan_ip() {
  local ip=""
  if command -v ip >/dev/null 2>&1; then
    ip="$(ip route get 1.1.1.1 2>/dev/null | awk '{for (i=1; i<=NF; i++) if ($i=="src") {print $(i+1); exit}}' || true)"
  fi
  if [ -z "$ip" ] && command -v hostname >/dev/null 2>&1; then
    ip="$(hostname -I 2>/dev/null | awk '{print $1}' || true)"
  fi
  if [ -z "$ip" ] && command -v ipconfig >/dev/null 2>&1; then
    ip="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true)"
  fi
  if [[ "$ip" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]] && [ "$ip" != "127.0.0.1" ]; then
    printf '%s' "$ip"
  fi
}

free_port() {
  local port="$1"
  local pids=""
  if command -v lsof >/dev/null 2>&1; then
    pids="$(lsof -tiTCP:"$port" -sTCP:LISTEN 2>/dev/null || true)"
    if [ -n "$pids" ]; then
      echo -e "${YELLOW}[!] Cổng $port đang bị chiếm (PID: $(echo "$pids" | tr '\n' ' ' | sed 's/ $//')), đang giải phóng...${NC}"
      kill -TERM $pids 2>/dev/null || true
      sleep 0.5
      pids="$(lsof -tiTCP:"$port" -sTCP:LISTEN 2>/dev/null || true)"
      if [ -n "$pids" ]; then
        kill -KILL $pids 2>/dev/null || true
        sleep 0.3
      fi
    fi
  elif command -v fuser >/dev/null 2>&1 && fuser "${port}/tcp" >/dev/null 2>&1; then
    echo -e "${YELLOW}[!] Cổng $port đang bị chiếm, đang giải phóng...${NC}"
    fuser -k "${port}/tcp" >/dev/null 2>&1 || true
    sleep 0.5
  fi
}

kill_tree() {
  local pid="$1"
  local sig="${2:-TERM}"
  [ -n "$pid" ] || return 0
  local children=""
  if command -v pgrep >/dev/null 2>&1; then
    children="$(pgrep -P "$pid" 2>/dev/null || true)"
  elif command -v ps >/dev/null 2>&1; then
    children="$(ps -o pid= --ppid "$pid" 2>/dev/null || true)"
  fi
  local child
  for child in $children; do
    kill_tree "$child" "$sig"
  done
  kill -"$sig" "$pid" 2>/dev/null || true
}

cleanup() {
  local exit_code="${1:-0}"
  if [ "$CLEANING_UP" -eq 1 ]; then
    return
  fi
  CLEANING_UP=1
  trap - INT TERM EXIT

  if [ -n "$LOG_TAIL_PID" ]; then
    kill_tree "$LOG_TAIL_PID" TERM
    wait "$LOG_TAIL_PID" 2>/dev/null || true
  fi

  if [ -n "$BACKEND_PID" ] || [ -n "$FRONTEND_PID" ]; then
    echo -e "\n${YELLOW}[!] Đang dừng các máy chủ...${NC}"
    [ -n "$BACKEND_PID" ] && kill_tree "$BACKEND_PID" TERM
    [ -n "$FRONTEND_PID" ] && kill_tree "$FRONTEND_PID" TERM

    local i=0
    while [ "$i" -lt 15 ]; do
      local alive=0
      [ -n "$BACKEND_PID" ] && kill -0 "$BACKEND_PID" 2>/dev/null && alive=1
      [ -n "$FRONTEND_PID" ] && kill -0 "$FRONTEND_PID" 2>/dev/null && alive=1
      [ "$alive" -eq 0 ] && break
      sleep 0.2
      i=$((i + 1))
    done

    [ -n "$BACKEND_PID" ] && kill -0 "$BACKEND_PID" 2>/dev/null && kill_tree "$BACKEND_PID" KILL
    [ -n "$FRONTEND_PID" ] && kill -0 "$FRONTEND_PID" 2>/dev/null && kill_tree "$FRONTEND_PID" KILL

    [ -n "$BACKEND_PID" ] && wait "$BACKEND_PID" 2>/dev/null || true
    [ -n "$FRONTEND_PID" ] && wait "$FRONTEND_PID" 2>/dev/null || true
    echo -e "${GREEN}[✓] Đã dừng toàn bộ Backend & Frontend an toàn.${NC}"
  fi

  exit "$exit_code"
}

show_failure_logs() {
  local service="$1"
  local logfile="$2"
  local subdir="${3:-}"
  echo -e "\n${RED}[LỖI] ${service} không khởi động được. 40 dòng log gần nhất (${logfile}):${NC}"
  echo -e "${DIM}----------------------------------------------------------------${NC}"
  tail -n 40 "$logfile" 2>/dev/null || true
  echo -e "${DIM}----------------------------------------------------------------${NC}"
  if grep -Eq "Cannot find module|ERR_MODULE_NOT_FOUND" "$logfile" 2>/dev/null; then
    if [ -n "$subdir" ]; then
      echo -e "${YELLOW}[Gợi ý] Có gói phụ thuộc mới chưa được cài đặt. Hãy chạy: cd ${subdir} && npm install${NC}"
    else
      echo -e "${YELLOW}[Gợi ý] Có gói phụ thuộc mới chưa được cài đặt. Hãy thử chạy 'npm install' trong thư mục tương ứng.${NC}"
    fi
  fi
  if grep -q "ENOSPC" "$logfile" 2>/dev/null; then
    echo -e "${YELLOW}[Gợi ý] Hệ thống hết giới hạn file watcher (inotify). Tăng giới hạn bằng:${NC}"
    echo -e "${YELLOW}        echo fs.inotify.max_user_watches=524288 | sudo tee -a /etc/sysctl.conf && sudo sysctl -p${NC}"
  fi
}

strip_ansi() {
  sed -E $'s/\x1b\\[[0-9;]*[a-zA-Z]//g' "$1" 2>/dev/null || true
}

# Dùng grep không có -q để tránh SIGPIPE dưới set -o pipefail
log_matches() {
  local logfile="$1"
  local pattern="$2"
  [ -f "$logfile" ] || return 1
  strip_ansi "$logfile" | grep -E "$pattern" >/dev/null 2>&1
}

trap 'cleanup 0' INT TERM
trap 'cleanup $?' EXIT

echo -e "${BLUE}================================================================${NC}"
echo -e "${BOLD}${CYAN}            🏛️   AURA MUSEUM - KHỞI CHẠY HỆ THỐNG             ${NC}"
echo -e "${BLUE}================================================================${NC}"

# 1. Kiểm tra môi trường Node.js
if ! command -v node >/dev/null 2>&1; then
  echo -e "${RED}[LỖI] Chưa cài đặt Node.js. Vui lòng cài Node.js >= 20.${NC}"
  exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
  echo -e "${RED}[LỖI] Chưa cài đặt npm.${NC}"
  exit 1
fi

# 2. Kiểm tra file .env
if [ ! -f "$BACKEND_DIR/.env" ]; then
  echo -e "${YELLOW}[!] Không tìm thấy back-end/.env, đang sao chép từ .env.example...${NC}"
  cp "$BACKEND_DIR/.env.example" "$BACKEND_DIR/.env"
fi

if [ ! -f "$FRONTEND_DIR/.env" ]; then
  echo -e "${YELLOW}[!] Không tìm thấy front-end/.env, đang sao chép từ .env.example...${NC}"
  cp "$FRONTEND_DIR/.env.example" "$FRONTEND_DIR/.env"
fi

# Đọc cổng và thông tin hiển thị từ .env
BACKEND_PORT="$(read_env_value "$BACKEND_DIR/.env" "PORT")"
if ! [[ "$BACKEND_PORT" =~ ^[0-9]+$ ]]; then
  BACKEND_PORT=3001
fi

FRONTEND_ORIGIN_ENV="$(read_env_value "$BACKEND_DIR/.env" "FRONTEND_ORIGIN")"
if [ -z "${FRONTEND_PORT:-}" ]; then
  if [[ "$FRONTEND_ORIGIN_ENV" =~ ^https?://(localhost|127\.0\.0\.1):([0-9]+) ]]; then
    FRONTEND_PORT="${BASH_REMATCH[2]}"
  else
    FRONTEND_PORT=5173
  fi
fi
if ! [[ "$FRONTEND_PORT" =~ ^[0-9]+$ ]]; then
  FRONTEND_PORT=5173
fi

ADMIN_EMAIL="$(read_env_value "$BACKEND_DIR/.env" "SEED_ADMIN_EMAIL")"
ADMIN_EMAIL="${ADMIN_EMAIL:-admin@aura.local}"

# 3. Kiểm tra node_modules
if [ ! -d "$BACKEND_DIR/node_modules" ]; then
  echo -e "${YELLOW}[!] Đang cài đặt thư viện cho back-end...${NC}"
  (cd "$BACKEND_DIR" && npm install)
fi

if [ ! -d "$FRONTEND_DIR/node_modules" ]; then
  echo -e "${YELLOW}[!] Đang cài đặt thư viện cho front-end...${NC}"
  (cd "$FRONTEND_DIR" && npm install)
fi

# 4. Dọn dẹp cổng nếu đang bị chiếm
free_port "$BACKEND_PORT"
free_port "$FRONTEND_PORT"

# 5. Chuẩn bị file log riêng để log khởi động không xóa hoặc đẩy trôi bảng link
mkdir -p "$LOG_DIR"
: > "$BACKEND_LOG"
: > "$FRONTEND_LOG"

echo -e "\n${CYAN}[1/2] Đang khởi động Backend (NestJS API :${BACKEND_PORT})...${NC}"
(cd "$BACKEND_DIR" && exec npm run dev -- --preserveWatchOutput) >"$BACKEND_LOG" 2>&1 &
BACKEND_PID=$!

echo -e "${CYAN}[2/2] Đang khởi động Frontend (Vite React :${FRONTEND_PORT})...${NC}"
(cd "$FRONTEND_DIR" && exec npm run dev -- --port "$FRONTEND_PORT" --strictPort --clearScreen false) >"$FRONTEND_LOG" 2>&1 &
FRONTEND_PID=$!

# 6. Chờ cả Backend và Frontend thực sự sẵn sàng rồi mới in bảng link
echo -e "${DIM}⏳ Đang chờ Backend và Frontend khởi động xong (tối đa ${START_TIMEOUT}s)...${NC}"

BACKEND_URL="http://127.0.0.1:${BACKEND_PORT}/api/health"
BACKEND_READY_URL="http://127.0.0.1:${BACKEND_PORT}/api/health/ready"
FRONTEND_URL="http://127.0.0.1:${FRONTEND_PORT}/"

BACKEND_READY=0
FRONTEND_READY=0
FRONTEND_POLLING_FALLBACK=0
START_TS="$(date +%s)"

while [ "$BACKEND_READY" -eq 0 ] || [ "$FRONTEND_READY" -eq 0 ]; do
  NOW_TS="$(date +%s)"
  ELAPSED=$((NOW_TS - START_TS))

  if [ "$BACKEND_READY" -eq 0 ]; then
    if ! kill -0 "$BACKEND_PID" 2>/dev/null; then
      show_failure_logs "Backend" "$BACKEND_LOG" "back-end"
      exit 1
    fi
    if log_matches "$BACKEND_LOG" 'Found [1-9][0-9]* errors?\.'; then
      sleep 0.5
      show_failure_logs "Backend (lỗi biên dịch TypeScript)" "$BACKEND_LOG" "back-end"
      exit 1
    fi
    if log_matches "$BACKEND_LOG" '^Node\.js v[0-9]+\.'; then
      sleep 0.5
      show_failure_logs "Backend (lỗi runtime khi khởi động)" "$BACKEND_LOG" "back-end"
      exit 1
    fi
    if check_http_ok "$BACKEND_URL"; then
      BACKEND_READY=1
      echo -e "  ${GREEN}[✓] Backend đã sẵn sàng (${ELAPSED}s)${NC}"
    fi
  fi

  if [ "$FRONTEND_READY" -eq 0 ]; then
    if ! kill -0 "$FRONTEND_PID" 2>/dev/null; then
      if [ "$FRONTEND_POLLING_FALLBACK" -eq 0 ] && grep -q "ENOSPC" "$FRONTEND_LOG" 2>/dev/null; then
        FRONTEND_POLLING_FALLBACK=1
        echo -e "  ${YELLOW}[!] Hệ thống đầy giới hạn file watcher (ENOSPC) — thử lại Frontend với CHOKIDAR_USEPOLLING=1...${NC}"
        : > "$FRONTEND_LOG"
        (cd "$FRONTEND_DIR" && exec env CHOKIDAR_USEPOLLING=1 npm run dev -- --port "$FRONTEND_PORT" --strictPort --clearScreen false) >"$FRONTEND_LOG" 2>&1 &
        FRONTEND_PID=$!
        continue
      fi
      show_failure_logs "Frontend" "$FRONTEND_LOG" "front-end"
      exit 1
    fi
    if check_http_ok "$FRONTEND_URL"; then
      FRONTEND_READY=1
      echo -e "  ${GREEN}[✓] Frontend đã sẵn sàng (${ELAPSED}s)${NC}"
    fi
  fi

  if [ "$BACKEND_READY" -eq 1 ] && [ "$FRONTEND_READY" -eq 1 ]; then
    break
  fi

  if [ "$ELAPSED" -ge "$START_TIMEOUT" ]; then
    echo -e "\n${RED}[LỖI] Quá thời gian chờ (${START_TIMEOUT}s) nhưng hệ thống chưa sẵn sàng.${NC}"
    [ "$BACKEND_READY" -eq 0 ] && show_failure_logs "Backend" "$BACKEND_LOG" "back-end"
    [ "$FRONTEND_READY" -eq 0 ] && show_failure_logs "Frontend" "$FRONTEND_LOG" "front-end"
    exit 1
  fi

  sleep 0.5 &
  wait $! 2>/dev/null || true
done

# Kiểm tra nhanh kết nối database (không chặn khởi động nếu DB chưa bật)
if check_http_ok "$BACKEND_READY_URL"; then
  DB_STATUS="${GREEN}Đã kết nối${NC}"
else
  DB_STATUS="${YELLOW}Chưa kết nối (kiểm tra DATABASE_URL / PostgreSQL)${NC}"
fi

LAN_IP="$(detect_lan_ip || true)"

# 7. In bảng liên kết sau khi cả hai máy chủ đã sẵn sàng
echo -e "\n${BLUE}================================================================${NC}"
echo -e "${GREEN}${BOLD}  ✅ HỆ THỐNG ĐÃ SẴN SÀNG! Bạn có thể truy cập các liên kết sau:${NC}"
echo -e "${BLUE}================================================================${NC}"
echo -e "  🌐 ${BOLD}Trang chủ Client:${NC}       ${CYAN}http://localhost:${FRONTEND_PORT}/${NC}"
echo -e "  🖼️  ${BOLD}Bộ sưu tập 2D:${NC}          ${CYAN}http://localhost:${FRONTEND_PORT}/collection${NC}"
echo -e "  🏛️  ${BOLD}Bảo tàng 3D (Tour):${NC}     ${CYAN}http://localhost:${FRONTEND_PORT}/tour${NC}"
echo -e "  🔐 ${BOLD}Đăng nhập CMS Admin:${NC}    ${CYAN}http://localhost:${FRONTEND_PORT}/admin/login${NC}"
echo -e "     • Email:    ${YELLOW}${ADMIN_EMAIL}${NC}"
echo -e "     • Mật khẩu: ${DIM}theo SEED_ADMIN_PASSWORD trong back-end/.env${NC}"
echo -e "  📚 ${BOLD}Backend Swagger Docs:${NC}   ${CYAN}http://localhost:${BACKEND_PORT}/api/docs${NC}"
echo -e "  🩺 ${BOLD}Kiểm tra Health:${NC}        ${CYAN}http://localhost:${BACKEND_PORT}/api/health${NC}"
echo -e "  🗄️  ${BOLD}Database (/ready):${NC}      ${DB_STATUS}"
if [ -n "$LAN_IP" ]; then
  echo -e "  📱 ${BOLD}Mạng LAN (điện thoại):${NC}  ${CYAN}http://${LAN_IP}:${FRONTEND_PORT}/${NC}"
fi
echo -e "${BLUE}================================================================${NC}"
echo -e "  📄 ${BOLD}Xem log riêng (không làm trôi danh sách link):${NC}"
echo -e "     • Backend:  ${DIM}tail -f ${BACKEND_LOG}${NC}"
echo -e "     • Frontend: ${DIM}tail -f ${FRONTEND_LOG}${NC}"
if [ "$SHOW_LOGS" -eq 0 ]; then
  echo -e "     • Hoặc chạy kèm log trực tiếp: ${DIM}./start.sh --logs${NC}"
fi
echo -e "${BLUE}----------------------------------------------------------------${NC}"
echo -e "${YELLOW}Nhấn Ctrl + C bất kỳ lúc nào để tắt cả 2 máy chủ.${NC}\n"

if [ "$SHOW_LOGS" -eq 1 ]; then
  echo -e "${DIM}--- Đang theo dõi log trực tiếp ---${NC}"
  tail -n 0 -f "$BACKEND_LOG" "$FRONTEND_LOG" &
  LOG_TAIL_PID=$!
fi

# 8. Theo dõi tiến trình để phát hiện nếu một máy chủ dừng đột ngột
while true; do
  if ! kill -0 "$BACKEND_PID" 2>/dev/null; then
    show_failure_logs "Backend (dừng đột ngột)" "$BACKEND_LOG" "back-end"
    exit 1
  fi
  if ! kill -0 "$FRONTEND_PID" 2>/dev/null; then
    show_failure_logs "Frontend (dừng đột ngột)" "$FRONTEND_LOG" "front-end"
    exit 1
  fi
  sleep 1 &
  wait $! 2>/dev/null || true
done
