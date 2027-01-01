FROM mcr.microsoft.com/playwright:v1.52.0-noble

WORKDIR /app

COPY package.json ./
RUN npm install --production

COPY . .

RUN mkdir -p browser-data secrets workspace

ENV NODE_ENV=production

CMD ["node", "monitor.js"]
