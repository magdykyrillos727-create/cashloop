ARG APEXWEAVE_STACK=node:22
FROM registry.apexweaveapp.com:5000/apexweave-stack-${APEXWEAVE_STACK}
RUN apk add --no-cache openssl 2>/dev/null || true
COPY package*.json yarn.lock* pnpm-lock.yaml* ./
RUN --mount=type=cache,target=/root/.npm if [ -f pnpm-lock.yaml ]; then corepack enable && pnpm install --frozen-lockfile; elif [ -f yarn.lock ]; then corepack enable && yarn install --frozen-lockfile; elif [ -f package-lock.json ]; then npm ci; else npm install; fi
COPY . .
RUN node -e "const fs=require('fs');const p='prisma/schema.prisma';if(fs.existsSync(p)){const c=fs.readFileSync(p,'utf8');if(!c.includes('binaryTargets')){fs.writeFileSync(p,c.replace('provider = \"prisma-client-js\"','provider = \"prisma-client-js\"\n  binaryTargets = [\"native\", \"linux-musl-openssl-3.0.x\", \"linux-musl-openssl-1.1.x\"]'))}}" 2>/dev/null || true
RUN npx prisma generate 2>/dev/null || true
RUN npm run build 2>/dev/null || true
EXPOSE 3000
HEALTHCHECK --interval=60s --timeout=10s --start-period=120s --retries=3 CMD curl -sf -o /dev/null http://localhost:3000/ || exit 1
CMD ["sh", "/opt/apexweave/start.sh"]
