FROM node:24-alpine
WORKDIR /app
COPY public public
COPY drive.js server.js quota.js package.json ./
RUN mkdir /data && chown node:node /data
USER node
ENV HOST=0.0.0.0 DB=/data/usage.sqlite
VOLUME /data
EXPOSE 3000
CMD ["node","server.js"]
