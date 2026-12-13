FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit
COPY index.html tour.html *.json vite.config.ts postcss.config.cjs ./
COPY public ./public
COPY src ./src
COPY tests ./tests
RUN VITE_API_BASE_URL=/api VITE_MEDIA_BASE_URL=/media npm run build

FROM nginx:stable-alpine AS runtime
RUN apk add --no-cache --upgrade 'busybox>=1.37.0-r32' 'busybox-binsh>=1.37.0-r32' 'ssl_client>=1.37.0-r32'
COPY nginx.conf /etc/nginx/nginx.conf
COPY --from=build /app/dist /srv/www
USER nginx
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=4s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/index.html || exit 1
ENTRYPOINT ["nginx", "-g", "daemon off;"]
