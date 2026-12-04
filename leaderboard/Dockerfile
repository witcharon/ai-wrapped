# Build from the repo root so the site can be bundled:
#   docker build -f leaderboard/Dockerfile -t leaderboard .
FROM node:24-alpine
WORKDIR /app
COPY leaderboard/*.mjs ./
COPY site/dist ./site
RUN mkdir /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8787
CMD ["node", "server.mjs", "--host", "0.0.0.0", "--port", "8787", "--db", "/data/leaderboard.db", "--static", "/app/site"]
