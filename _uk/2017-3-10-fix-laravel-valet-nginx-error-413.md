---
title: Як виправити помилку Nginx 413 у Laravel Valet
permalink: /uk/fix-laravel-valet-nginx-error-413
tags: [Nginx]
---

## Помилка Nginx 413: Request entity too large

Я натрапив на цю помилку, коли імпортував тестові дані до плагіна WordPress CoursePress Pro на новому сайті Valet.

Досить лише збільшити `client_max_body_size` у конфігурації Nginx цього сайту.

```
atom ~/.valet/Nginx/example.dev
```

У моєму випадку треба було додати новий рядок для `client_max_body_size` і задати йому `500M`.

```
server {
    listen 443 ssl http2;
    server_name example.dev;
    root /;
    charset utf-8;
    client_max_body_size 500M;
```

Насамкінець треба перезапустити valet.

```
valet restart
```
