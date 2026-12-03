FROM node:20-slim

# Cài openssl và ca-certificates cho Prisma & HTTPS requests
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Cài dependencies và generate Prisma Client
COPY package*.json ./
COPY prisma/schema.prisma ./prisma/schema.prisma
RUN npm install && npx prisma generate

# Copy source code và build TypeScript
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# Tạo thư mục uploads có quyền ghi cho non-root user (UID 1000 trên Hugging Face Spaces)
RUN mkdir -p /app/public/uploads && chmod -R 777 /app/public/uploads

ENV NODE_ENV=production
ENV PORT=7860

EXPOSE 7860

CMD ["npm", "run", "start"]
