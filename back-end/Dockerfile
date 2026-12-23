FROM node:24-trixie-slim AS base
WORKDIR /app
COPY package.json package-lock.json ./

FROM base AS build
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit
COPY nest-cli.json tsconfig.json ./
COPY src ./src
RUN npm run build && test -s dist/config/data-source.js && test -s dist/main.js \
    && find dist \( -name '*.map' -o -name '*.d.ts' \) -delete

FROM base AS dependencies
# TypeORM kéo lại hai peer tùy chọn devOptional ngay cả khi npm ci --omit=dev.
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --no-audit \
    && rm -rf node_modules/ts-node node_modules/typescript \
    && find node_modules/.bin -xtype l -delete

RUN mkdir -p /data/public/media /data/storage/quarantine

FROM gcr.io/distroless/nodejs24-debian13:nonroot AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=3001 PATH=/nodejs/bin:/usr/bin:/bin
COPY --from=dependencies /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=dependencies --chown=65532:65532 /data/ /app/
USER 65532:65532
ENTRYPOINT []
EXPOSE 3001
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node","-e","fetch('http://127.0.0.1:3001/api/health/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node", "dist/main.js"]
