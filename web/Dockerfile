# Multi-stage build: compile the Vite bundle, then serve it with Nginx.
# Nginx also reverse-proxies /api and /auth to the Corteza `server` container, so the app
# is same-origin with the API (no CORS) — the production mirror of the Vite dev proxy.

# --- build stage ---
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# VITE_* values are read from web/.env at build time. The OAuth client secret is baked into
# the bundle here — a documented known limitation of a public SPA against Corteza (no public
# client mode). The production fix is a BFF proxy; see the docs.
RUN npm run build

# --- serve stage ---
FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
