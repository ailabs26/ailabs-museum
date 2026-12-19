#!/usr/bin/env bash

# ==============================================================================
# Aura Museum - Start Script for Backend & Frontend
# Sử dụng: ./start.sh hoặc bash start.sh
# ==============================================================================

set -eu

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT_DIR/back-end"
FRONTEND_DIR="$ROOT_DIR/front-end"

# Màu hiển thị terminal
GREEN='\033[0;32m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BOLD='\033[1m'
NC='\033[0m' # No Color

echo -e "${BLUE}================================================================${NC}"
echo -e "${BOLD}${CYAN}            🏛️   AURA MUSEUM - KHỞI CHẠY HỆ THỐNG             ${NC}"
echo -e "${BLUE}================================================================${NC}"

# 1. Kiểm tra môi trường Node.js
if ! command -v node >/dev/null 2>&1; then
    echo -e "${RED}[LỖI] Chưa cài đặt Node.js. Vui lòng cài Node.js 24.${NC}"
    exit 1
fi

if [[ $(node -p "process.versions.node.split('.')[0]") != 24 ]]; then
    echo "Khuyến nghị Node 24 (nvm use)." >&2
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

# 3. Kiểm tra node_modules
if [ ! -d "$BACKEND_DIR/node_modules" ]; then
    echo -e "${YELLOW}[!] Đang cài đặt thư viện cho back-end...${NC}"
    (cd "$BACKEND_DIR" && npm ci)
fi

if [ ! -d "$FRONTEND_DIR/node_modules" ]; then
    echo -e "${YELLOW}[!] Đang cài đặt thư viện cho front-end...${NC}"
    (cd "$FRONTEND_DIR" && npm ci)
fi

# Không can thiệp tiến trình bên ngoài. Mỗi dev server có nhóm riêng.
for port in 3001 5173; do
    if (echo >"/dev/tcp/localhost/$port") 2>/dev/null; then
        echo "Cổng $port đang được dùng. Hãy kiểm tra trước khi chạy lại." >&2
        exit 1
    fi
done
set -m

echo -e "\n${CYAN}[1/2] Đang khởi động Backend (NestJS API :3001)...${NC}"
(cd "$BACKEND_DIR" && npm run dev) &
BACKEND_PID=$!

echo -e "${CYAN}[2/2] Đang khởi động Frontend (Vite React :5173)...${NC}"
(cd "$FRONTEND_DIR" && npm run dev) &
FRONTEND_PID=$!

# Bắt sự kiện thoát (Ctrl+C) để dọn dẹp sạch tiến trình
cleanup() {
    echo -e "\n\n${YELLOW}[!] Đang dừng các máy chủ...${NC}"
    kill -TERM -- "-$BACKEND_PID" 2>/dev/null || true
    kill -TERM -- "-$FRONTEND_PID" 2>/dev/null || true
    wait "$BACKEND_PID" 2>/dev/null || true
    wait "$FRONTEND_PID" 2>/dev/null || true
    echo -e "${GREEN}[✓] Đã dừng toàn bộ Backend & Frontend an toàn.${NC}"
}

trap cleanup EXIT
trap "exit 130" INT TERM

echo -e "\n${BLUE}================================================================${NC}"
echo -e "${GREEN}${BOLD}  ĐANG KHỞI ĐỘNG! Bạn có thể truy cập các liên kết sau:${NC}"
echo -e "${BLUE}================================================================${NC}"
echo -e "  🌐 ${BOLD}Trang chủ Client:${NC}       ${CYAN}http://localhost:5173/${NC}"
echo -e "  🏛️  ${BOLD}Bảo tàng 3D (Tour):${NC}     ${CYAN}http://localhost:5173/tour${NC}"
echo -e "  🔐 ${BOLD}Đăng nhập CMS Admin:${NC}    ${CYAN}http://localhost:5173/admin/login${NC}"
echo -e "  📚 ${BOLD}Backend Swagger Docs:${NC}   ${CYAN}http://localhost:3001/api/docs${NC}"
echo -e "  🩺 ${BOLD}Kiểm tra Health:${NC}        ${CYAN}http://localhost:3001/api/health${NC}"
echo -e "${BLUE}================================================================${NC}"
echo -e "${YELLOW}Nhấn Ctrl + C bất kỳ lúc nào để tắt cả 2 máy chủ.${NC}\n"

# Giữ script chạy và in log
wait -n

