# Build the Vite app, then serve the static files with nginx.
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# Where the other SASTRA apps live (see src/config/links.ts); set by docker-compose.yml.
ARG VITE_CHAT_APP_URL= VITE_ADMIN_URL= VITE_PUBLIC_SITE_URL=
ARG VITE_CHAT_APP_PORT= VITE_ADMIN_PORT= VITE_PUBLIC_SITE_PORT=
RUN npm run build

FROM nginx:1.28-alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
HEALTHCHECK --interval=15s --timeout=3s --retries=3 CMD wget -qO /dev/null http://127.0.0.1/ || exit 1
