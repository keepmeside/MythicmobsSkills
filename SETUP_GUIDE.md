# 🚀 Hướng Dẫn Setup MythicMobs AI Generator

MythicMobs AI Generator là ứng dụng web sử dụng AI để tự động tạo YAML configuration cho plugin MythicMobs của Minecraft.

---

## 📋 Yêu Cầu Hệ Thống

| Thành phần | Phiên bản khuyến nghị |
|------------|----------------------|
| Node.js | v18+ hoặc v20+ |
| npm | v9+ |
| Redis | (Tùy chọn) v7+ |
| PostgreSQL | (Tùy chọn) v14+ cho MCP Memory |

---

## 🗂️ Cấu Trúc Dự Án

```
MythicmobsSkills/
├── client/          # Frontend - Next.js 16 + React 19
├── server/          # Backend - Express.js API + AI Generator
├── package.json     # Root dependencies
└── SETUP_GUIDE.md   # File này
```

---

## ⚡ Quick Start (Cách nhanh nhất)

### Bước 1: Clone dự án
```bash
git clone <repository-url>
cd MythicmobsSkills
```

### Bước 2: Cấu hình Backend

```bash
cd server
npm install
```

Tạo file `.env` trong thư mục `server/`:

```env
# === BẮT BUỘC ===
PORT=5000

# API Key cho LLM (chọn một trong các option sau)
# Option 1: OpenAI
OPENAI_API_KEY=sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx

# Option 2: Anthropic Claude
ANTHROPIC_API_KEY=sk-ant-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx

# Option 3: Custom OpenAI-compatible endpoint
TROLLLLM_API_KEY=your-api-key
TROLLLLM_BASE_URL=https://your-llm-endpoint.com/v1

# === TÙY CHỌN - Model Configuration ===
DEFAULT_MODEL=claude-sonnet-4-5-20250929
MODEL_PLANNER=claude-haiku-4-5-20251001
MODEL_LOGIC=gpt-4o
MODEL_EFFECTS=claude-sonnet-4-5-20250929
MODEL_VALIDATE=claude-opus-4-5-20251101
USE_OPUS_FOR_COMPLEX=1

# === TÙY CHỌN - Redis (cho Queue System) ===
REDIS_URL=redis://127.0.0.1:6379

# === TÙY CHỌN - MCP Memory (Learning System) ===
USE_MCP_MEMORY=false
MEMORY_DB_URL=postgresql://user:password@localhost:5432/mcp_ai_memory

# === TÙY CHỌN - GitHub Integration ===
GITHUB_TOKEN=ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

### Bước 3: Chạy Backend

```bash
cd server
npm run start
```

Server sẽ chạy tại: `http://localhost:5000`

### Bước 4: Cấu hình Frontend

```bash
cd client
npm install
```

Tạo file `.env.local` trong thư mục `client/`:

```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:5000
```

### Bước 5: Chạy Frontend

```bash
cd client
npm run dev
```

Frontend sẽ chạy tại: `http://localhost:3000`

---

## 🎉 Sử Dụng

1. Mở trình duyệt và truy cập: `http://localhost:3000`
2. Nhập mô tả skill/mob bạn muốn tạo
3. Chọn chế độ (Skill, Mob, hoặc Both)
4. Click "Generate" và chờ AI tạo YAML

---

## 🔧 Cấu Hình Nâng Cao

### Redis (Queue System)

Nếu muốn sử dụng queue cho async jobs:

1. Cài đặt Redis:
   - **Windows**: Tải từ [Redis for Windows](https://github.com/microsoftarchive/redis/releases) hoặc dùng Docker
   - **macOS**: `brew install redis`
   - **Linux**: `sudo apt install redis-server`

2. Chạy Redis:
   ```bash
   redis-server
   ```

3. Thêm vào `.env`:
   ```env
   REDIS_URL=redis://127.0.0.1:6379
   ```

4. Chạy worker (terminal riêng):
   ```bash
   cd server
   npm run start:worker
   ```

### PostgreSQL + MCP Memory (Learning System)

Để bật hệ thống học từ feedback với semantic search và knowledge graph:

#### Bước 1: Cài đặt PostgreSQL

```bash
# Ubuntu/Debian
sudo apt install -y postgresql postgresql-contrib

# macOS
brew install postgresql

# Windows - tải từ https://www.postgresql.org/download/windows/
```

#### Bước 2: Cài đặt pgvector Extension

**Option 1: Docker (Recommended)**
```bash
docker run -d --name postgres-vector \
  -e POSTGRES_PASSWORD=yourpassword \
  -e POSTGRES_DB=mcp_ai_memory \
  -p 5432:5432 \
  pgvector/pgvector:pg16
```

**Option 2: Ubuntu/Debian**
```bash
# PostgreSQL 16
sudo apt install -y postgresql-16-pgvector

# PostgreSQL 15
sudo apt install -y postgresql-15-pgvector
```

**Option 3: Build from Source**
```bash
git clone --branch v0.7.0 https://github.com/pgvector/pgvector.git
cd pgvector
make
sudo make install
```

#### Bước 3: Tạo Database

```bash
sudo -u postgres psql
```

```sql
CREATE DATABASE mcp_ai_memory;
\c mcp_ai_memory
CREATE EXTENSION IF NOT EXISTS vector;
\q
```

#### Bước 4: Setup MCP Memory

```bash
cd server/mcp-memory
npm install
npm run build
npm run migrate
```

#### Bước 5: Cấu hình `.env`

```env
USE_MCP_MEMORY=true
MEMORY_DB_URL=postgresql://username:password@localhost:5432/mcp_ai_memory
```

#### Memory Types & Knowledge Graph

MCP Memory hỗ trợ các loại memory:

| Type | Mô tả |
|------|-------|
| `insight` | Patterns và learnings hữu ích |
| `error` | Lỗi cần tránh |
| `example` | Ví dụ tốt để follow |
| `fact` | Thông tin factual |
| `rule` | Rules hoặc constraints |

Knowledge Graph relations:

| Relation | Mô tả |
|----------|-------|
| `related_to` | Liên quan chung |
| `causes` | A gây ra B |
| `contradicts` | A mâu thuẫn với B |
| `supplements` | A bổ sung cho B |
| `supersedes` | A thay thế B |



## 📌 Chạy Cả 2 Services Cùng Lúc

Mở 2 terminal windows:

**Terminal 1 - Backend:**
```bash
cd server
npm run start
```

**Terminal 2 - Frontend:**
```bash
cd client
npm run dev
```

---

## 🐳 Docker (Coming Soon)

*Sẽ cập nhật Docker Compose configuration sau.*

---

## 🔍 Troubleshooting

### Lỗi thường gặp

| Lỗi | Nguyên nhân | Cách sửa |
|-----|-------------|----------|
| `ECONNREFUSED localhost:5000` | Backend chưa chạy | Chạy `npm run start` trong thư mục `server/` |
| `API key invalid` | API key sai hoặc chưa cấu hình | Kiểm tra `.env` file |
| `YAML parse error` | Lỗi từ AI response | Thử lại hoặc điều chỉnh prompt |
| `Redis connection failed` | Redis chưa chạy | Chạy Redis hoặc tắt bằng cách bỏ `REDIS_URL` |

### Kiểm tra Health

- **Backend**: `http://localhost:5000/health`
- **API Docs**: `http://localhost:5000/api-docs` (Swagger UI)

---

## 📁 API Endpoints Chính

| Method | Endpoint | Mô tả |
|--------|----------|-------|
| POST | `/api/mythic/generate` | Tạo YAML từ prompt |
| GET | `/health` | Kiểm tra server status |
| GET | `/api-docs` | Swagger documentation |

---

## 💡 Tips

1. **Quality Mode**:
   - `fast`: Nhanh, phù hợp skill đơn giản
   - `balanced`: Cân bằng (mặc định)
   - `quality`: Chất lượng cao, skill phức tạp

2. **RAG Refresh**: Bật "Refresh Wiki" để cập nhật context từ MythicMobs Wiki

3. **Auto-Fix**: Hệ thống tự động sửa lỗi YAML phổ biến

---

## 📝 Production Deployment (Ubuntu 22.04/24.04)

Hướng dẫn chi tiết deploy production-ready trên Ubuntu Server.

---

### 1️⃣ Chuẩn Bị Server

#### Cập nhật hệ thống
```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y curl wget git build-essential
```

#### Cài đặt Node.js 20 LTS
```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
node -v  # Verify: v20.x.x
npm -v   # Verify: 10.x.x
```

#### Cài đặt PM2 (Process Manager)
```bash
sudo npm install -g pm2
pm2 --version
```

---

### 2️⃣ Cài Đặt Redis

```bash
sudo apt install -y redis-server
sudo systemctl enable redis-server
sudo systemctl start redis-server
redis-cli ping  # Expected: PONG
```

**Cấu hình bảo mật Redis:**
```bash
sudo nano /etc/redis/redis.conf
```

Thay đổi:
```conf
# Chỉ cho phép local connections
bind 127.0.0.1 ::1

# Đặt password
requirepass your_redis_password_here

# Tắt các lệnh nguy hiểm
rename-command FLUSHDB ""
rename-command FLUSHALL ""
rename-command DEBUG ""
```

```bash
sudo systemctl restart redis-server
```

---

### 3️⃣ Cài Đặt PostgreSQL (cho MCP Memory)

```bash
sudo apt install -y postgresql postgresql-contrib
sudo systemctl enable postgresql
sudo systemctl start postgresql
```

**Tạo database và user:**
```bash
sudo -u postgres psql
```

```sql
CREATE USER mythicuser WITH PASSWORD 'your_secure_password';
CREATE DATABASE mcp_ai_memory OWNER mythicuser;
GRANT ALL PRIVILEGES ON DATABASE mcp_ai_memory TO mythicuser;
\q
```

---

### 4️⃣ Clone và Setup Ứng Dụng

```bash
# Tạo thư mục app
sudo mkdir -p /var/www/mythicmobs
sudo chown $USER:$USER /var/www/mythicmobs
cd /var/www/mythicmobs

# Clone repository
git clone <your-repo-url> .

# Install dependencies
cd server && npm ci --production
cd ../client && npm ci && npm run build
```

---

### 5️⃣ Cấu Hình Environment Variables

**Backend (`/var/www/mythicmobs/server/.env`):**
```env
# === SERVER ===
NODE_ENV=production
PORT=5000

# === API KEYS (BẮT BUỘC - chọn một hoặc nhiều) ===
OPENAI_API_KEY=sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
ANTHROPIC_API_KEY=sk-ant-xxxxxxxxxxxxxxxxxxxxxxxx

# Hoặc custom endpoint
TROLLLLM_API_KEY=your-api-key
TROLLLLM_BASE_URL=https://your-llm-endpoint.com/v1

# === MODEL CONFIGURATION ===
DEFAULT_MODEL=claude-sonnet-4-5-20250929
MODEL_PLANNER=claude-haiku-4-5-20251001
MODEL_LOGIC=gpt-4o
MODEL_EFFECTS=claude-sonnet-4-5-20250929
MODEL_VALIDATE=claude-opus-4-5-20251101
USE_OPUS_FOR_COMPLEX=1

# === REDIS ===
REDIS_URL=redis://:your_redis_password@127.0.0.1:6379

# === POSTGRESQL (MCP Memory) ===
USE_MCP_MEMORY=true
MEMORY_DB_URL=postgresql://mythicuser:your_secure_password@localhost:5432/mcp_ai_memory

# === SECURITY ===
CORS_ORIGIN=https://yourdomain.com
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX=100
```

**Frontend (`/var/www/mythicmobs/client/.env.local`):**
```env
NEXT_PUBLIC_API_BASE_URL=https://api.yourdomain.com
```

---

### 6️⃣ Setup MCP Memory (Optional)

```bash
cd /var/www/mythicmobs/server/mcp-memory
npm install
npm run build
npm run migrate
```

---

### 7️⃣ Cấu Hình PM2

**Tạo file ecosystem config (`/var/www/mythicmobs/ecosystem.config.js`):**
```javascript
module.exports = {
  apps: [
    {
      name: 'mythic-api',
      cwd: '/var/www/mythicmobs/server',
      script: 'server.js',
      instances: 'max',
      exec_mode: 'cluster',
      env: {
        NODE_ENV: 'production',
        PORT: 5000
      },
      max_memory_restart: '1G',
      error_file: '/var/log/mythicmobs/api-error.log',
      out_file: '/var/log/mythicmobs/api-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z'
    },
    {
      name: 'mythic-worker',
      cwd: '/var/www/mythicmobs/server',
      script: 'queue/worker.js',
      instances: 2,
      exec_mode: 'cluster',
      env: {
        NODE_ENV: 'production'
      },
      max_memory_restart: '512M',
      error_file: '/var/log/mythicmobs/worker-error.log',
      out_file: '/var/log/mythicmobs/worker-out.log'
    },
    {
      name: 'mythic-frontend',
      cwd: '/var/www/mythicmobs/client',
      script: 'npm',
      args: 'start',
      env: {
        NODE_ENV: 'production',
        PORT: 3000
      },
      max_memory_restart: '512M',
      error_file: '/var/log/mythicmobs/frontend-error.log',
      out_file: '/var/log/mythicmobs/frontend-out.log'
    }
  ]
};
```

**Tạo thư mục logs và chạy PM2:**
```bash
sudo mkdir -p /var/log/mythicmobs
sudo chown $USER:$USER /var/log/mythicmobs

cd /var/www/mythicmobs
pm2 start ecosystem.config.js
pm2 save
pm2 startup  # Setup auto-start khi reboot
```

---

### 8️⃣ Cài Đặt Nginx Reverse Proxy

```bash
sudo apt install -y nginx
sudo systemctl enable nginx
```

**Tạo config (`/etc/nginx/sites-available/mythicmobs`):**
```nginx
# Rate limiting
limit_req_zone $binary_remote_addr zone=mythic_limit:10m rate=10r/s;

# Backend API
upstream mythic_api {
    server 127.0.0.1:5000;
    keepalive 64;
}

# Frontend
upstream mythic_frontend {
    server 127.0.0.1:3000;
    keepalive 64;
}

# Redirect HTTP to HTTPS
server {
    listen 80;
    listen [::]:80;
    server_name yourdomain.com api.yourdomain.com;
    return 301 https://$host$request_uri;
}

# Frontend (Main domain)
server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name yourdomain.com;

    # SSL certificates (Let's Encrypt)
    ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;

    # Security headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    # Gzip
    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml;

    location / {
        proxy_pass http://mythic_frontend;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}

# Backend API (api subdomain)
server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name api.yourdomain.com;

    ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;

    # Security headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;

    # Rate limiting
    limit_req zone=mythic_limit burst=20 nodelay;

    # Max upload size
    client_max_body_size 10M;

    location / {
        proxy_pass http://mythic_api;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        
        # Timeout settings cho AI generation
        proxy_connect_timeout 60s;
        proxy_send_timeout 120s;
        proxy_read_timeout 120s;
    }

    # Health check - không rate limit
    location /health {
        limit_req off;
        proxy_pass http://mythic_api/health;
    }
}
```

**Enable site và test:**
```bash
sudo ln -s /etc/nginx/sites-available/mythicmobs /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

---

### 9️⃣ SSL với Let's Encrypt

```bash
sudo apt install -y certbot python3-certbot-nginx

# Tạo certificate
sudo certbot --nginx -d yourdomain.com -d api.yourdomain.com

# Auto-renewal (đã được setup tự động)
sudo certbot renew --dry-run
```

---

### 🔟 Firewall (UFW)

```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
sudo ufw status
```

---

### 1️⃣1️⃣ Security Hardening

#### Tạo user riêng cho app
```bash
sudo useradd -r -s /bin/false mythicapp
sudo chown -R mythicapp:mythicapp /var/www/mythicmobs
```

#### Secure file permissions
```bash
find /var/www/mythicmobs -type d -exec chmod 755 {} \;
find /var/www/mythicmobs -type f -exec chmod 644 {} \;
chmod 600 /var/www/mythicmobs/server/.env
chmod 600 /var/www/mythicmobs/client/.env.local
```

#### Cài đặt Fail2Ban
```bash
sudo apt install -y fail2ban
sudo systemctl enable fail2ban
sudo systemctl start fail2ban
```

---

### 1️⃣2️⃣ Monitoring & Logs

#### PM2 Monitoring
```bash
pm2 monit           # Real-time monitoring
pm2 logs            # View all logs
pm2 logs mythic-api # View specific app logs
pm2 status          # Check status
```

#### Setup PM2 Web Dashboard (Optional)
```bash
pm2 plus  # Link với PM2.io dashboard
```

#### Log Rotation
```bash
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 7
```

---

### 1️⃣3️⃣ Backup Script

**Tạo script (`/var/www/mythicmobs/backup.sh`):**
```bash
#!/bin/bash
BACKUP_DIR="/var/backups/mythicmobs"
DATE=$(date +%Y%m%d_%H%M%S)

mkdir -p $BACKUP_DIR

# Backup PostgreSQL
pg_dump -U mythicuser mcp_ai_memory > $BACKUP_DIR/db_$DATE.sql

# Backup data folder
tar -czf $BACKUP_DIR/data_$DATE.tar.gz /var/www/mythicmobs/server/data

# Xóa backup cũ hơn 7 ngày
find $BACKUP_DIR -type f -mtime +7 -delete

echo "Backup completed: $DATE"
```

```bash
chmod +x /var/www/mythicmobs/backup.sh

# Add to crontab (daily at 2am)
(crontab -l 2>/dev/null; echo "0 2 * * * /var/www/mythicmobs/backup.sh") | crontab -
```

---

### 1️⃣4️⃣ Update/Deployment Script

**Tạo script (`/var/www/mythicmobs/deploy.sh`):**
```bash
#!/bin/bash
set -e

cd /var/www/mythicmobs

echo "📥 Pulling latest changes..."
git pull origin main

echo "📦 Installing backend dependencies..."
cd server && npm ci --production

echo "📦 Building frontend..."
cd ../client && npm ci && npm run build

echo "🔄 Restarting services..."
pm2 reload ecosystem.config.js

echo "✅ Deployment completed!"
pm2 status
```

```bash
chmod +x /var/www/mythicmobs/deploy.sh
```

---

### 1️⃣5️⃣ Health Check Monitoring

**Tạo script kiểm tra (`/var/www/mythicmobs/healthcheck.sh`):**
```bash
#!/bin/bash
API_URL="http://localhost:5000/health"
FRONTEND_URL="http://localhost:3000"

api_status=$(curl -s -o /dev/null -w "%{http_code}" $API_URL)
frontend_status=$(curl -s -o /dev/null -w "%{http_code}" $FRONTEND_URL)

if [ "$api_status" != "200" ]; then
    echo "⚠️ API is down! Restarting..."
    pm2 restart mythic-api
fi

if [ "$frontend_status" != "200" ]; then
    echo "⚠️ Frontend is down! Restarting..."
    pm2 restart mythic-frontend
fi
```

```bash
chmod +x /var/www/mythicmobs/healthcheck.sh

# Run every 5 minutes
(crontab -l 2>/dev/null; echo "*/5 * * * * /var/www/mythicmobs/healthcheck.sh") | crontab -
```

---

### 📊 Kiểm Tra Final

```bash
# Services status
pm2 status
sudo systemctl status nginx
sudo systemctl status redis
sudo systemctl status postgresql

# Test endpoints
curl -I https://yourdomain.com
curl https://api.yourdomain.com/health

# Check logs nếu có lỗi
pm2 logs --lines 50
sudo tail -f /var/log/nginx/error.log
```

---

## 🤝 Hỗ Trợ

Nếu gặp vấn đề, hãy kiểm tra:
1. Node.js version >= 18
2. Tất cả dependencies đã install
3. File `.env` đã cấu hình đúng
4. Cả backend và frontend đều đang chạy

---

*Được tạo bởi Development Team - 2024/2025*
