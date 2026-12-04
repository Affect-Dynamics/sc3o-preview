FROM node:22-bookworm AS runtime-fetch
COPY deploy/install-runtime.sh /install-runtime.sh
RUN sh /install-runtime.sh /opt/ic3o

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production IC3O_ROOT=/opt/ic3o SC3O_DATA=/data SC3O_PORT=8788 SC3O_BIND=0.0.0.0 SC3O_PRIVATE_DEPLOY=1 SC3O_REQUIRE_RUNTIME=1 SC3O_LIVE_ENABLED=0
COPY --from=runtime-fetch /opt/ic3o /opt/ic3o
COPY package.json core.mjs intake-sources.mjs server.mjs collective.mjs templates.mjs export.mjs infrastructure.mjs boxlite-provider.mjs remote-run.mjs ./
COPY public ./public
COPY test ./test
COPY deploy/smoke.mjs ./deploy/smoke.mjs
RUN mkdir -p /data && chown node:node /data
USER node
# Includes the actual pinned native runtime test; build fails on incompatibility.
RUN npm test
EXPOSE 8788
VOLUME ["/data"]
HEALTHCHECK --interval=15s --timeout=4s --start-period=10s --retries=3 CMD ["node", "-e", "fetch('http://127.0.0.1:8788/healthz',{signal:AbortSignal.timeout(3000)}).then(r=>{if(!r.ok)process.exitCode=1}).catch(()=>{process.exitCode=1})"]
CMD ["node", "server.mjs"]
