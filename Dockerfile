FROM node:22
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY . .
ENV PORT=8080
ENV CASHLOOP_SEED=1
EXPOSE 8080
CMD ["node", "src/server.js"]
