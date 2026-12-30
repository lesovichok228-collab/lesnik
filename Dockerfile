FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY shared ./shared
COPY server ./server
COPY client ./client
ENV PORT=8080
EXPOSE 8080
CMD ["node","server/server.js"]
