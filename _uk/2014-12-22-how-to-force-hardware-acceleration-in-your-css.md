---
title: Як примусово ввімкнути апаратне прискорення в CSS
permalink: /uk/how-to-force-hardware-acceleration-in-your-css
tags: [CSS]
---

Хочете, щоб ваші CSS-анімації були ідеально плавними? Можливо, варто перекласти цю роботу на GPU (графічний процесор). Таке перекладання називають апаратним прискоренням. Деякі властивості, як-от 3D-трансформації, GPU обробляє й так, але браузер можна до цього і підштовхнути.

```css
.box {
	transform: translateZ(0);
}

// or
.box {
	transform: translate3d(0, 0, 0);
}
```

Жоден із цих варіантів нічого не змінить на вигляд, але скаже браузерові: «Ого, друже, для CPU це занадто гаряче, відправ це кудись в інше місце».

Щоразу, коли ми працюємо з 3D-трансформаціями, продуктивність може зрости ще й від того, що додати perspective і backface-visibility.

```css
.box {
	transform: translate3d(0, 0, 0);
	backface-visibility: hidden;
	perspective: 1000;
}
```

*Майте на увазі, що я не використовував вендорні префікси, щоб показати ідею без усього цього зайвого набору префіксів.

## А що з JavaScript?

JavaScript варто використовувати тоді, коли анімаціями треба керувати: ставити на паузу, зупиняти, пускати назад чи сповільнювати. Висувні меню і простіші самодостатні стани інтерфейсу працюватимуть краще на CSS.

## Порівняння

Нижче поруч показано CSS з апаратним прискоренням, CSS без нього та анімацію на jQuery. Видно, що translate замість left робить те саме, але рух виходить стабільнішим і плавнішим, хоч на цьому рівні різниця ледь помітна.

<p data-height="268" data-theme-id="7049" data-slug-hash="OPRpPM" data-default-tab="result" data-user="fusco" class='codepen'>Дивіться Pen <a href='http://codepen.io/fusco/pen/OPRpPM/'>Animation Experiment with Hardware Acceleration</a> від Joseph Fusco (<a href='http://codepen.io/fusco'>@fusco</a>) на <a href='http://codepen.io'>CodePen</a>.</p>
<script async src="//assets.codepen.io/assets/embed/ei.js"></script>
