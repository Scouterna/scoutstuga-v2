# The website
FROM node:24-alpine AS site
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY tsconfig.json ./
COPY public public
COPY src src
RUN GENERATE_SOURCEMAP=false npm run build

# The server's libraries
FROM node:24-alpine AS server
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund

# What runs: one process that serves the website and the API. All settings come from the environment.
FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=server /app/server/node_modules server/node_modules
COPY server/package.json server/
COPY server/src server/src
COPY --from=site /app/build build
USER 1000
EXPOSE 8080
CMD ["node", "server/src/index.ts"]
