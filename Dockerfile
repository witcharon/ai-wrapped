# The promo site as a static image: builds site/dist, then serves it with nginx on port 80.
# The ranking service is not part of this image (see leaderboard/README.md).
FROM node:24-alpine AS build
WORKDIR /src
COPY . .
RUN node site/build.mjs

FROM nginx:alpine
COPY --from=build /src/site/dist /usr/share/nginx/html
RUN sed -i 's|access_log .*;|access_log off;|' /etc/nginx/nginx.conf
EXPOSE 80
