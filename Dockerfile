FROM node:20-alpine AS dependencies
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci

FROM node:20-alpine AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
ARG NEXT_PUBLIC_SITE_URL
ARG SITE_OPERATOR_NAME
ARG PRIVACY_CONTACT_EMAIL
ARG TERMS_JURISDICTION
RUN test -n "$NEXT_PUBLIC_SITE_URL" && test -n "$SITE_OPERATOR_NAME" && test -n "$PRIVACY_CONTACT_EMAIL" && test -n "$TERMS_JURISDICTION" || (echo "Set the public site URL and legal identity values at build time." >&2 && exit 1)
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
ENV SITE_OPERATOR_NAME="$SITE_OPERATOR_NAME"
ENV PRIVACY_CONTACT_EMAIL=$PRIVACY_CONTACT_EMAIL
ENV TERMS_JURISDICTION="$TERMS_JURISDICTION"
COPY --from=dependencies /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
USER nextjs
EXPOSE 3000
ENV PORT=3000
CMD ["node", "server.js"]
