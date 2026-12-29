# API: Node with Chromium for the PDFs.
FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends chromium ca-certificates openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/prisma.config.mjs backend/
COPY backend/src/models backend/src/models
COPY frontend/package.json frontend/
# The Prisma command-line tool is kept: it applies migrations at start.
RUN npm ci -w backend --include-workspace-root=false
COPY backend backend
ENV NODE_ENV=production CHROME_PATH=/usr/bin/chromium UPLOAD_DIR=/data/uploads
RUN mkdir -p /data/uploads && chown -R node:node /data /app
USER node
WORKDIR /app/backend
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s CMD node -e "fetch('http://127.0.0.1:4000/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["sh", "-c", "npm run db:migrate && node server.js"]
