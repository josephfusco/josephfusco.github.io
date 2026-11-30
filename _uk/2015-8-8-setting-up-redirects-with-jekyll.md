---
title: Як налаштувати переспрямування в Jekyll
permalink: /uk/setting-up-redirects-with-jekyll
tags: [Jekyll]
---

Якщо ви, як і я, розміщуєте свій сайт на Jekyll на GitHub, дечим доводиться жертвувати. На жаль, GitHub Pages не підтримує `.htaccess`. Тож варіантів для переспрямувань лишається дуже мало. Я натрапив на чудовий плагін [Jekyll Redirect From](https://github.com/jekyll/jekyll-redirect-from), з яким переспрямування налаштовуються досить легко.

## Встановлення

Завантажте плагін у свій проєкт. Найшвидше просто встановити його з командного рядка.

```sh
gem install jekyll-redirect-from
```

Далі додайте такий рядок до свого `_config.yml`:

```yml
gems:
  - jekyll-redirect-from
```

Насамкінець додайте стару адресу до front matter наявної сторінки, на яку має вести переспрямування.

```yml
redirect_from: "/foo"
```

## Приклад

Скажімо, ми хочемо, щоб старий допис `/redirect-jibjab` зі старого сайту переспрямовував на цей допис. Тоді до YAML front matter *цього* допису треба додати ось що.

```yml
---
layout: post
title: Setting Up Redirects With Jekyll
redirect_from: "/redirect-jibjab"
---
```

## Проблеми

Із цим плагіном іноді на мить видно проміжну сторінку переспрямування, згенеровану з простого HTML без стилів. Вигляд у неї доволі негарний, але вже обговорюють, як покращити це власними HTML-шаблонами для таких сторінок. Дивіться [Issue #55](https://github.com/jekyll/jekyll-redirect-from/issues/55)
