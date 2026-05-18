# docker/php/Dockerfile — Laravel app container (php-fpm + nginx behind supervisord)
FROM php:8.3-fpm-bookworm AS base

ARG WWWUSER=1000
ARG WWWGROUP=1000

RUN apt-get update && apt-get install -y --no-install-recommends \
        nginx \
        supervisor \
        git unzip curl \
        libicu-dev libzip-dev libonig-dev libxml2-dev libpng-dev libjpeg-dev libfreetype-dev \
        default-mysql-client \
        ffmpeg \
    && rm -rf /var/lib/apt/lists/*

# PHP extensions
RUN docker-php-ext-configure intl \
    && docker-php-ext-configure gd --with-freetype --with-jpeg \
    && docker-php-ext-install -j$(nproc) \
        pdo_mysql mysqli intl zip bcmath pcntl sockets opcache mbstring exif gd \
    && pecl install redis && docker-php-ext-enable redis

# Composer
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

# Node 20
RUN curl -fsSL https://deb.nodesource.com/setup_20.x | bash - \
    && apt-get update && apt-get install -y --no-install-recommends nodejs \
    && rm -rf /var/lib/apt/lists/*

# Non-root user
RUN groupadd --gid ${WWWGROUP} sail \
    && useradd --uid ${WWWUSER} --gid sail --create-home --shell /bin/bash sail

WORKDIR /var/www/html

# nginx config + supervisord
COPY docker/php/nginx.conf /etc/nginx/sites-available/default
COPY docker/php/supervisord.conf /etc/supervisor/conf.d/supervisord.conf
COPY docker/php/php.ini /usr/local/etc/php/conf.d/zz-app.ini

EXPOSE 80
CMD ["supervisord", "-n"]
