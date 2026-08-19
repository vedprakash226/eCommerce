FROM node:22.22.2-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/db/package.json packages/db/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN npm ci

COPY tsconfig.base.json eslint.config.mjs ./
COPY apps/api apps/api
COPY packages/db packages/db
COPY packages/shared packages/shared
RUN npm run db:generate \
  && npm run build --workspace @ecommerce/shared \
  && npm run build --workspace @ecommerce/db \
  && npm run build --workspace @ecommerce/api \
  && npm prune --omit=dev

FROM node:22.22.2-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /app/node_modules ./node_modules
COPY --from=build --chown=app:app /app/apps/api/dist ./apps/api/dist
COPY --from=build --chown=app:app /app/packages/db ./packages/db
COPY --from=build --chown=app:app /app/packages/shared/dist ./packages/shared/dist
COPY --from=build --chown=app:app /app/apps/api/package.json ./apps/api/package.json
COPY --from=build --chown=app:app /app/packages/db/package.json ./packages/db/package.json
COPY --from=build --chown=app:app /app/packages/shared/package.json ./packages/shared/package.json
USER app
EXPOSE 4000
CMD ["node", "apps/api/dist/main.js"]
