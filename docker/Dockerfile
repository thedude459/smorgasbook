FROM node:24-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 BUILD_FOR_DOCKER=1
COPY package.json package-lock.json ./
# No package needs its scripts, and a hijacked one could do harm with them.
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build && mkdir /data

# Holds Node.js and little else: no shell, no package manager, no root user.
FROM gcr.io/distroless/nodejs24-debian13:nonroot@sha256:5fdb66b60fd1637afb585b529db7d4a3c58df77d6deecae93e6fb918844497fe
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000 \
    DATABASE_URL=file:/data/cookbook.db SCAN_STORE=folder SCAN_FOLDER=/data/scans
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
COPY --from=build --chown=nonroot:nonroot /data /data
VOLUME /data
EXPOSE 3000
HEALTHCHECK --start-period=20s CMD ["/nodejs/bin/node", "-e", "fetch('http://127.0.0.1:' + process.env.PORT + '/sign-in').then((page) => process.exit(page.ok ? 0 : 1), () => process.exit(1))"]
CMD ["server.js"]
