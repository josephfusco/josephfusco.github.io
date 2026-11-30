---
title: Як вивести змінні Sass просто на сторінку
permalink: /uk/output-sass-variables-directly-to-page
tags: [Sass]
---

Якщо інтерполювати змінну Sass у властивість `content` для `html:before`, змінну видно на сторінці без додаткової розмітки.

Можна дістати і тип змінної. Функцією Sass `type-of()` ми перевіряємо тип змінної, а тоді інтерполюємо його в псевдоелемент поруч зі змінною. У цьому прикладі маємо рядок із кодом SVG.

![виведена змінна Sass]({{ site.url }}/assets/images/output-sass-variable-0.png)

Щоб не використовувати і `html:before`, і `html:after`, ці два елементи можна розділити за допомогою `\A`: так читається легше.

![виведена змінна Sass із новим рядком]({{ site.url }}/assets/images/output-sass-variable-1.png)

Оскільки градієнтами можна малювати горизонтальні смуги, зробімо 2 окремі секції: одну для типу змінної, другу для значення.

![виведена змінна Sass із новим рядком і градієнтним тлом]({{ site.url }}/assets/images/output-sass-variable-2.png)

## Міксин

```scss
@mixin output($val, $z: 10000) {
	$type: null;
	@if (type-of($val) == string) {
		$type: 'string';
	}
	@else if (type-of($val) == number) {
		$type: 'number';
	}
	@else if (type-of($val) == bool) {
		$type: 'bool';
	}
	@else if (type-of($val) == color) {
		$type: 'color';
	}
	@at-root {
		html {
			&:after {
				background: linear-gradient(to bottom, #d800ff 0, #d800ff 45px, #ed71ef 30px);
				bottom: 0;
				box-sizing: border-box;
				color: #222;
				content: '(#{$type})\A\A\A#{$val}';
				font: bold 15px/15px monospace;
				left: 0;
				padding: 15px;
				position: fixed;
				white-space: pre-wrap;
				width: 100%;
				z-index: $z;
			}
		}
	}
}
```

## Демо

[Дивитися демо на CodePen](http://codepen.io/fusco/pen/XpxBQx)
