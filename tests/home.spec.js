const { test, expect } = require('./fixtures');

const PROJECTS = ['Catwalk Clash', 'Brackish', 'Presence API', 'RiffPress', 'LexGrade', 'LexBunker', 'WPGraphQL IDE', 'VennyD', 'MaizeKit'];

test('Now shows the first three projects and the projects page lists them all', async ({ page }) => {
  await page.goto('/projects/');
  expect(await page.locator('.work h3 a').allTextContents()).toEqual(PROJECTS);

  await page.goto('/');
  const names = await page.locator('.work h3 a').allTextContents();
  expect(names).toEqual(PROJECTS.slice(0, 3));
  await expect(page.locator('.more-note a[href="/projects/"]')).toHaveCount(1);
  await expect(page.locator('.work a[href*="sync-storage"]')).toHaveCount(0);
});

test('Lately reads as days, one line per repository', async ({ page }) => {
  await page.goto('/');
  const list = page.locator('[data-lately]');
  await expect(list).not.toHaveAttribute('aria-busy', /.*/);

  const rows = await list.locator('li').evaluateAll((lis) => lis.map((li) => ({
    day: li.classList.contains('lately-day'),
    text: li.textContent.replace(/\s+/g, ' ').trim(),
    href: li.querySelector('.lately-line > a')?.href || '',
  })));

  const days = rows.filter((r) => r.day);
  const lines = rows.filter((r) => !r.day);
  expect(days.length).toBeGreaterThan(1);
  expect(lines.length).toBeGreaterThan(0);
  expect(lines.length).toBeLessThanOrEqual(12);

  for (const l of lines) {
    expect(l.text, 'release bookkeeping').not.toMatch(/release \d|Update to version .* from GitHub/i);
    expect(l.text, 'commit-type prefix').not.toMatch(/^[a-z][\w-]*(\([^)]*\))?!?:\s/);
  }

  // within a day, a repository gets one line
  let day = '';
  const seen = new Set();
  for (const r of rows) {
    if (r.day) { day = r.text; continue; }
    const repo = (r.href.match(/^https:\/\/github\.com\/([^/]+\/[^/]+)/) || [])[1];
    if (!repo) continue;
    expect(seen.has(day + repo), `${repo} twice on ${day}`).toBe(false);
    seen.add(day + repo);
  }
});

test('Lately leaves out a release, whichever branch it was cut from', async ({ page }) => {
  // the relay answers for one made-up repository: two releases and the work they shipped
  const merged = (n, subject) => ({ date: '2026-12-30', subject, what: 'Merged a pull request in WordPress/example-plugin', url: `https://github.com/WordPress/example-plugin/pull/${n}` });
  await page.route('https://josephfus.co/wp-activity', (route) => route.fulfill({ json: { items: [
    merged(3, 'chore(trunk): release 0.4.0'),
    merged(2, 'chore: release example-plugin 0.3.1'),
    merged(1, 'fix: keep the caret where it was'),
  ] } }));
  await page.goto('/');
  const list = page.locator('[data-lately]');
  await expect(list).not.toHaveAttribute('aria-busy', /.*/);
  await expect(list.locator('li:not(.lately-day)').first()).toHaveText('Keep the caret where it was');
});

test('Writing keeps the 1.75rem grid, years included', async ({ page }) => {
  await page.goto('/');
  const off = await page.evaluate(() => {
    const unit = parseFloat(getComputedStyle(document.documentElement).fontSize) * 1.75;
    const h2 = document.querySelector('#writing > h2');
    return [...document.querySelectorAll('#writing li, #writing .posts-year')]
      .map((el) => ({ text: el.textContent.trim().slice(0, 24), top: (el.offsetTop - h2.offsetTop) % unit, height: el.offsetHeight % unit }))
      .filter((r) => r.top !== 0 || r.height !== 0);
  });
  expect(off).toEqual([]);
});

test('a clamped Lately line hides its third line whole', async ({ page }) => {
  await page.goto('/');
  const list = page.locator('[data-lately]');
  await expect(list).not.toHaveAttribute('aria-busy', /.*/);
  // padding on the clamped box is where the hidden line used to show through
  const padded = await list.locator('.lately-line').evaluateAll((els) => els.filter((el) => {
    const cs = getComputedStyle(el);
    return parseFloat(cs.paddingTop) || parseFloat(cs.paddingBottom);
  }).map((el) => el.textContent.slice(0, 30)));
  expect(padded).toEqual([]);
});
