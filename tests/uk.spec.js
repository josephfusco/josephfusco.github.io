const { test, expect } = require('./fixtures');

// The Ukrainian edition is a second set of pages under /uk/. What could
// break: its posts counted among the English ones, a page speaking the
// wrong language, a switch that leads nowhere.

test('the English writing index lists only English posts', async ({ page }) => {
  await page.goto('/writing/');
  const hrefs = await page.locator('.by-year .row-main a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  expect(hrefs.length).toBeGreaterThan(0);
  expect(hrefs.filter((h) => h.startsWith('/uk'))).toEqual([]);
});

test('the Ukrainian writing index has every post, in Ukrainian', async ({ page }) => {
  await page.goto('/writing/');
  const english = await page.locator('.by-year .row-main a').count();
  await page.goto('/uk/writing/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk');
  const hrefs = await page.locator('.by-year .row-main a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  expect(hrefs).toHaveLength(english);
  expect(hrefs.every((h) => h.startsWith('/uk/'))).toBe(true);
});

for (const [from, to] of [['/', '/uk/'], ['/about/', '/uk/about/'], ['/labels', '/uk/labels']]) {
  test(`${from} and ${to} lead to each other`, async ({ page }) => {
    await page.goto(from);
    await page.locator('.footer-tools a[hreflang="uk"]').click();
    await expect(page).toHaveURL(new RegExp(to.replace(/\//g, '\\/') + '$'));
    await expect(page.locator('html')).toHaveAttribute('lang', 'uk');
    await expect(page.locator('.site-nav a')).toHaveText(['Про мене', 'Проєкти', 'Дописи']);
    await page.locator('.footer-tools a[hreflang="en"]').click();
    await expect(page).toHaveURL(new RegExp(from.replace(/\//g, '\\/') + '$'));
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });
}
