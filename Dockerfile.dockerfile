# ============================================
# ИСОД МВД РОССИИ - DOCKERFILE
# Многоступенчатая сборка для оптимизации
# ============================================

# ===== СТАДИЯ 1: Билд =====
FROM node:18-alpine AS builder

WORKDIR /app

# Установка build dependencies
RUN apk add --no-cache \
    python3 \
    make \
    g++ \
    git \
    ca-certificates

# Копирование package.json
COPY package*.json ./
COPY package-lock.json* ./

# Установка зависимостей (только production)
RUN npm ci --only=production --ignore-scripts

# ===== СТАДИЯ 2: Приложение =====
FROM node:18-alpine

# Установка runtime dependencies
RUN apk add --no-cache \
    tzdata \
    curl \
    ca-certificates \
    postgresql-client \
    redis \
    && ln -sf /usr/share/zoneinfo/Europe/Moscow /etc/localtime \
    && echo "Europe/Moscow" > /etc/timezone

# Создание пользователя
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

WORKDIR /app

# Копирование зависимостей из билд-стадии
COPY --from=builder --chown=nodejs:nodejs /app/node_modules ./node_modules

# Копирование исходного кода
COPY --chown=nodejs:nodejs . .

# Создание необходимых директорий
RUN mkdir -p uploads logs backups temp && \
    chown -R nodejs:nodejs uploads logs backups temp && \
    chmod 755 uploads logs backups temp

# Проверка наличия файлов
RUN test -f server.js || (echo "server.js not found" && exit 1)

# Настройка NODE_ENV
ENV NODE_ENV=production
ENV PORT=3000
ENV TZ=Europe/Moscow

# Открытие порта
EXPOSE 3000

# Healthcheck
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:3000/api/health || exit 1

# Переключение на непривилегированного пользователя
USER nodejs

# Запуск приложения
CMD ["node", "server.js"]