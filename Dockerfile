FROM node:22-bookworm-slim
WORKDIR /app
COPY --chown=node:node src ./src
RUN mkdir -p /app/data && chown node:node /app/data
USER node
CMD ["node","--experimental-strip-types","src/main.ts"]
