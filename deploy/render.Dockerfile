# One service for Render: the API also serves the built frontend, so both share one address and sign-in cookies work.
FROM node:24-bookworm-slim AS web
WORKDIR /app
COPY package.json package-lock.json ./
COPY frontend/package.json frontend/
COPY backend/package.json backend/
RUN npm ci -w frontend --include-workspace-root=false --ignore-scripts
COPY frontend frontend
RUN npm run build -w frontend

FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends chromium ca-certificates openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/prisma.config.mjs backend/
COPY backend/src/models backend/src/models
COPY frontend/package.json frontend/
RUN npm ci -w backend --include-workspace-root=false
COPY backend backend
COPY --from=web /app/frontend/dist web
ENV NODE_ENV=production CHROME_PATH=/usr/bin/chromium CHROME_NO_SANDBOX=true UPLOAD_DIR=/data/uploads WEB_DIR=/app/web
RUN mkdir -p /data/uploads && chown -R node:node /data /app
USER node
WORKDIR /app/backend
EXPOSE 4000
# Migrate, make sure the roles and the first administrator exist, then serve. Each step is safe to repeat.
CMD ["sh", "-c", "npm run db:migrate && if [ -n \"$SEED_ADMIN_PASSWORD\" ]; then node seeders/seed.js; fi && exec node server.js"]
