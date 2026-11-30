---
title: Як зробити висувне меню лише на CSS
permalink: /uk/creating-an-off-canvas-menu-with-just-css
tags: [CSS]
---

Висувні меню з’являються всюди, і на це є причина. Вони дають зосередитися на вмісті, чудово підходять для сенсорних пристроїв і добре працюють в адаптивній верстці.

Це підхід до висувного меню лише на CSS, тож нам знадобиться перемикач із прапорця, який вмикатиме відкритий і закритий стани. Якщо ви зараз думаєте: «Як же це прапорець відкриє меню на самому CSS?», не хвилюйтеся! Трохи далі розберемо, як це працює.

```html
<body>
	<input id="menu-trigger" type="checkbox" />
	<label for="menu-trigger">MENU</label>
</body>
```

Наступний крок: додати одразу під ним наше меню й обгортку для вмісту сторінки.

```html
<body>
	<input id="menu-trigger" type="checkbox" />
	<label for="menu-trigger">MENU</label>

	<header>
		<ul class="menu">
			<li><a href="#">link</a></li>
			<li><a href="#">link</a></li>
			<li><a href="#">link</a></li>
			<li><a href="#">link</a></li>
			<li><a href="#">link</a></li>
		</ul>
	</header>

	<div id="content">

	</div>
</body>
```

Зверніть увагу, що перемикач, обгортка меню та обгортка вмісту стоять на одному рівні. Трохи згодом це відіграє вирішальну роль.

## Перемикач

Отже, повернімося до того прапорця…

Ми використаємо селектор псевдокласу checked. Наш label стоїть одразу під input, і це дає змогу застосувати селектор сусіднього елемента, бо іноді приємно мати менше HTML-розмітки, та й ці штуки просто чудові.

```css
#menu-trigger {
	display: none;
}

#menu-trigger + label {
	background-color: #333;
	color: #FFF;
	cursor: pointer;
	padding: 20px 10px;
	margin: 10px;
	position: fixed;
	top: 0;
	left: 0;
	z-index: 1; /* since the trigger comes first in our markup */
	border-radius: 8px;
	-webkit-transition: -webkit-transform .3s ease;
	transition: transform .3s ease;
	-webkit-user-select: none;
	-khtml-user-select: none;
	-moz-user-select: none;
	-ms-user-select: none;
	user-select: none;
}
```

Іноді від подвійного клацання текст MENU виділяється. Цьому можна запобігти, якщо задати user-select: none.

## Меню

Наше меню буде загорнуте в header, який матиме фіксоване положення і буде зсунутий за край ліворуч на свою ширину. Для overflow варто задати auto, щоб на менших екранах вашим сайтом було не важко користуватися.

```css
header {
	background-color: #333;
	height: 100%;
	width: 250px;
	overflow: auto;
	position: fixed;
	top: 0;
	left: 0;
	-webkit-transform: translateX(-250px);
	-ms-transform: translateX(-250px);
	transform: translateX(-250px);
	-webkit-transition: -webkit-transform .3s ease;
	transition: transform .3s ease;
}

ul.menu > li > a {
	color: #AAA;
	text-decoration: none;
	padding: 10px 30px;
	display: block;
}

ul.menu > li > a:hover {
	background-color: #222;
	color: #FFF;
}
```

## Вміст

Створювати обгортку для вмісту не обов’язково, але вона підсилює загальний ефект: сторінка зсувається праворуч, поки меню виїжджає.

```css
body {
	overflow-x: hidden; /* prevent a horizontal scrollbar from pushing the content right */
}

#content {
	-webkit-transition: -webkit-transform .3s ease;
	transition: transform .3s ease;
}
```

## А тепер найцікавіше!

Скористайтеся селектором checked, щоб відповідно зсунути всі 3 частини. Пам’ятайте, що в початковому стані має бути задано transition, щоб вийшов ефект ковзання.

```css
#menu-trigger:checked + label {
	-webkit-transform: translateX(250px);
	-ms-transform: translateX(250px);
	transform: translateX(250px);
}

#menu-trigger:checked ~ header {
	-webkit-transform: translateX(0px);
	-ms-transform: translateX(0px);
	transform: translateX(0px);
}

#menu-trigger:checked ~ #content {
	-webkit-transform: translateX(250px);
	-ms-transform: translateX(250px);
	transform: translateX(250px);
}
```

## Демо

<p data-height="300" data-theme-id="27795" data-slug-hash="bNwQGJ" data-default-tab="result" data-user="fusco" data-embed-version="2" data-pen-title="CSS Triggered Side Menu" class="codepen">Дивіться Pen <a href="http://codepen.io/fusco/pen/bNwQGJ/">CSS Triggered Side Menu</a> від Joseph Fusco (<a href="http://codepen.io/fusco">@fusco</a>) на <a href="http://codepen.io">CodePen</a>.</p>
<script async src="https://production-assets.codepen.io/assets/embed/ei.js"></script>
