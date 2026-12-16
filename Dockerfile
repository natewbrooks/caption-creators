FROM node:24-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package*.json ./
RUN npm ci
COPY . .
# The 1024px source avatars are 143 MB and never shown above 256px
RUN apk add --no-cache imagemagick && mogrify -resize 256x256 public/avatars/*.png
RUN npm run build && npm prune --omit=dev && rm -rf .next/cache

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=build /app/package.json /app/next.config.mjs ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/server ./server
USER node
EXPOSE 3000
CMD ["node", "server/server.js"]
