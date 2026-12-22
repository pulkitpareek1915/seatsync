# Shared Dockerfile for all services:
#   docker build --build-arg SERVICE=booking -t seatsync-booking .

FROM node:20-alpine AS deps
WORKDIR /app
# manifests first so the npm ci layer stays cached until dependencies change
COPY package.json package-lock.json ./
COPY packages/common/package.json packages/common/
COPY services/gateway/package.json services/gateway/
COPY services/auth/package.json services/auth/
COPY services/event/package.json services/event/
COPY services/booking/package.json services/booking/
COPY services/payment/package.json services/payment/
COPY services/notification/package.json services/notification/
COPY services/worker/package.json services/worker/
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

FROM node:20-alpine
ARG SERVICE
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY packages/common packages/common
COPY services/${SERVICE} services/${SERVICE}
USER node
WORKDIR /app/services/${SERVICE}
# exec form so node gets SIGTERM directly (npm start would swallow it)
CMD ["node", "src/index.js"]