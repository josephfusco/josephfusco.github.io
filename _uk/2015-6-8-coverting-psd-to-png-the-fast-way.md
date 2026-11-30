---
title: Як швидко конвертувати .psd у .png
permalink: /uk/coverting-psd-to-png-the-fast-way
tags: [Командний рядок]
---

Фронтенд-розробникові часом треба швидко зазирнути в дизайн. Коли я це писав, у мене була тека з приблизно 25 надісланими мені файлами .psd, і до них потрібні були менші, зручніші «прев’ю». Я не хотів відкривати кожен файл і експортувати його в png, та й узагалі запускати Photoshop! Тож ось що я придумав.

Відкрийте термінал.

Спершу нам знадобиться бібліотека [imagemagick](http://www.imagemagick.org/script/index.php). Її можна встановити менеджером пакунків для OSX [homebrew](http://brew.sh/).

```sh
brew update
brew install imagemagick
```

Коли imagemagick встановлено, просто перейдіть через `cd` до теки з усіма .psd і вставте це:

```sh
mkdir -p _png; for f in *.psd; do convert ${f}[0] _png/${f}.png; done
```
Залежно від розміру кожного .psd це може тривати довгенько. Просто дайте вашому маку зробити свою справу.

Вітаю! Нові файли .png тепер лежать у `currentdirectory/_png/`.

Щоб наступного разу було швидше, це можна навіть записати в alias!

```sh
alias psd2png='mkdir -p _png; for f in *.psd; do convert ${f}[0] _png/${f}.png; done'
```
