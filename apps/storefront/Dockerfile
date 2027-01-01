# syntax=docker/dockerfile:1.7

FROM node:22.23.1-alpine AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN corepack enable

FROM base AS deps
COPY package.json yarn.lock .yarnrc.yml ./
COPY .yarn ./.yarn
COPY packages ./packages
COPY apps/medusa-blog/package.json ./apps/medusa-blog/package.json
COPY apps/storefront/package.json ./apps/storefront/package.json
COPY integration-tests/package.json ./integration-tests/package.json
COPY integration-tests/http/package.json ./integration-tests/http/package.json
COPY integration-tests/modules/package.json ./integration-tests/modules/package.json
RUN yarn install --immutable --mode=skip-build

FROM deps AS builder
ARG NEXT_PUBLIC_MEDUSA_BACKEND_URL=http://localhost:9000
ARG NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY=
ARG NEXT_PUBLIC_MEDUSA_REGION_ID=
ARG NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD=0
ENV NEXT_PUBLIC_MEDUSA_BACKEND_URL=$NEXT_PUBLIC_MEDUSA_BACKEND_URL \
    NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY=$NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY \
    NEXT_PUBLIC_MEDUSA_REGION_ID=$NEXT_PUBLIC_MEDUSA_REGION_ID \
    NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD=$NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD \
    NODE_ENV=production

COPY tsconfig.json* _tsconfig.base.json ./
COPY apps/storefront ./apps/storefront

RUN yarn workspace @medusajs/types build \
 && yarn workspace @medusajs/js-sdk build \
 && yarn workspace @ainura/storefront build

FROM node:22.23.1-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=8000

RUN addgroup --system --gid 1001 nodejs \
 && adduser --system --uid 1001 nextjs

COPY --from=builder --chown=nextjs:nodejs /app/apps/storefront/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/storefront/.next/static ./apps/storefront/.next/static
COPY --from=builder --chown=nextjs:nodejs /app/apps/storefront/public ./apps/storefront/public
COPY --from=builder --chown=nextjs:nodejs /app/apps/storefront/scripts ./apps/storefront/scripts
COPY --from=builder --chown=nextjs:nodejs /app/apps/storefront/src/lib/server ./apps/storefront/src/lib/server

USER nextjs
EXPOSE 8000

HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8000) + '/api/health/live').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "apps/storefront/server.js"]
