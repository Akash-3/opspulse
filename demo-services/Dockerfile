FROM node:24-alpine
WORKDIR /app
COPY --chown=node:node index.js ./index.mjs
USER node
ENV DEMO_BIND=0.0.0.0
EXPOSE 4311
HEALTHCHECK --interval=10s --timeout=3s CMD ["node","-e","fetch('http://127.0.0.1:4311/probe/000000000000000000000000').then(r=>process.exit(r.ok?0:1))"]
CMD ["node","index.mjs"]
