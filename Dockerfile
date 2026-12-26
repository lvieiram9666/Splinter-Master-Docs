FROM node:24-alpine
WORKDIR /app
COPY index.html editor.html app.js landing.js detect.js model.js style.css editor.css logo.svg ./
COPY drive.js server.js quota.js package.json ./
RUN mkdir /data && chown node:node /data
USER node
ENV HOST=0.0.0.0 DB=/data/usage.sqlite
VOLUME /data
EXPOSE 3000
CMD ["node","server.js"]
