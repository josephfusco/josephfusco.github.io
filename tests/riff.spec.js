const { test, expect } = require('./fixtures');

const RIFF = 'https://open.riffpress.com/demo/';

function track(id, title) {
  return { id: String(id), type: 'audio', locked: false, title, artist: 'A chorus', album: 'An album', duration: 75, art: [], src: `${RIFF}?riff-file=${id}` };
}

// Riff's player is the Riff's to test. This stands in for it: the same
// door (window.riff, riff:ready, riff:play), and nothing behind it.
const PLAYER = `
  const root = document.getElementById('riff');
  const say = (name) => root.dispatchEvent(new CustomEvent('riff:' + name, { bubbles: true }));
  let queue = [], at = -1, playing = false;
  const kept = JSON.parse(sessionStorage.getItem('riff:state') || 'null');
  if (kept) ({ queue, at, playing } = kept);
  const keep = () => sessionStorage.setItem('riff:state', JSON.stringify({ queue, at, playing }));
  window.riff = {
    play(tracks, i) { queue = tracks; at = i; playing = true; root.hidden = false; keep(); say('track'); say('play'); },
    toggle() { playing = !playing; keep(); say(playing ? 'play' : 'pause'); },
    current: () => queue[at] || null,
    playing: () => playing,
  };
  root.hidden = at < 0;
  say('ready');
`;

async function riff(page) {
  const asked = [];
  await page.route('https://open.riffpress.com/**', (route) => {
    const url = route.request().url();
    asked.push(url);
    if (url.includes('/riff/v1/tracks')) return route.fulfill({ json: { items: [track(17, "Lo, How a Rose E'er Blooming"), track(20, 'Coventry Carol'), track(18, 'Joy to the World')] } });
    if (url.includes('/assets/riff.js')) return route.fulfill({ contentType: 'application/javascript', body: PLAYER });
    if (/\.css(\?|$)/.test(url)) return route.fulfill({ contentType: 'text/css', body: '' });
    return route.fulfill({ contentType: 'application/javascript', body: '' });
  });
  return asked;
}

test('a pressed row brings Riff’s player to the foot of the page and plays in it', async ({ page }) => {
  const asked = await riff(page);
  await page.goto('/projects/');
  const list = page.locator('[data-riff-tracks]');
  await expect(list).not.toHaveAttribute('aria-busy', /.*/);
  await expect(list.locator('button').first()).toHaveText('1Lo, How a Rose E’er Blooming');
  await expect(list.locator('time').first()).toHaveText('1:15');
  // the page leaves one track of the album out
  await expect(list.locator('li')).toHaveCount(2);
  await expect(list).not.toContainText('Coventry Carol');

  // a row is one line of the 1.75rem grid
  const heights = await list.locator('li').evaluateAll((lis) => lis.map((li) => li.offsetHeight));
  const unit = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize) * 1.75);
  expect(heights).toEqual([unit, unit]);

  // until a row is pressed, the list is all that was asked of the Riff
  expect(asked.filter((url) => !url.includes('/riff/v1/tracks'))).toEqual([]);
  await expect(page.locator('#riff')).toHaveCount(0);

  await list.getByRole('button', { name: 'Play Joy to the World' }).click();
  await expect(page.locator('#riff .riff-bar')).toBeVisible();
  // the bar ends with a way to close the player, which is Riff's own dismiss
  await expect(page.locator('#riff .riff-bar-end > button').last()).toHaveAttribute('data-riff-action', 'dismiss');
  await expect(page.locator('#riff .riff-bar').getByRole('button', { name: 'Close player' })).toBeVisible();
  await expect(list.locator('li').nth(1)).toHaveAttribute('aria-current', 'true');
  const row = list.getByRole('button', { name: 'Pause Joy to the World' });
  await expect(row).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => window.riff.current().title)).toBe('Joy to the World');

  // the same row again pauses it
  await row.click();
  await expect(list.getByRole('button', { name: 'Play Joy to the World' })).toHaveAttribute('aria-pressed', 'false');
});

test('the player follows its queue to the next page', async ({ page }) => {
  const asked = await riff(page);
  await page.goto('/about/');
  await page.waitForLoadState('networkidle');
  await expect(page.locator('#riff')).toHaveCount(0);
  expect(asked).toEqual([]);

  await page.evaluate(() => sessionStorage.setItem('riff:state', JSON.stringify({ queue: [{ id: '18', title: 'Joy to the World' }], at: 0, playing: true })));
  await page.goto('/writing/');
  await expect(page.locator('#riff .riff-bar')).toBeVisible();
});

test('while the player holds a queue a link changes the page without loading one', async ({ page }) => {
  await riff(page);
  await page.goto('/projects/');
  const nav = page.locator('.site-nav');

  // with no player a link loads its page
  await page.evaluate(() => { window.same = true; });
  await nav.getByRole('link', { name: 'About' }).click();
  await expect(page).toHaveURL(/\/about\/?$/);
  expect(await page.evaluate(() => window.same)).toBeUndefined();

  await page.goto('/projects/');
  await page.locator('[data-riff-tracks]').getByRole('button', { name: 'Play Joy to the World' }).click();
  await expect(page.locator('#riff .riff-bar')).toBeVisible();
  await page.evaluate(() => { window.same = true; });

  // the host sends /about on to /about/ over http, which a fetch may not follow
  await page.route('**/about', (route) => (route.request().resourceType() === 'fetch' ? route.abort() : route.fallback()));
  await nav.getByRole('link', { name: 'About' }).click();
  await expect(page).toHaveURL(/\/about\/$/);
  await expect(page).toHaveTitle(/About/);
  await expect(page.locator('main h1')).toContainText('About');
  await expect(nav.getByRole('link', { name: 'About' })).toHaveAttribute('aria-current', 'page');
  await expect(nav.getByRole('link', { name: 'Projects' })).not.toHaveAttribute('aria-current', /.*/);
  await expect(page.locator('[data-riff-tracks]')).toHaveCount(0);
  // the footer stayed, and its link to the other language follows the page
  await expect(page.locator('.footer-tools a[rel="alternate"]')).toHaveAttribute('href', '/uk/about/');
  // the same document, and the player still holding its track
  expect(await page.evaluate(() => window.same)).toBe(true);
  expect(await page.evaluate(() => window.riff.current().title)).toBe('Joy to the World');
  // the reader's own bird is back on the wire
  await expect(page.locator('.powerline .wire-bird')).toHaveCount(1);

  // the front page's own script runs on the page brought in
  await page.locator('.site-name').click();
  await expect(page).toHaveURL(/127\.0\.0\.1:\d+\/$/);
  await expect(page.locator('[data-lately] li').first()).not.toHaveClass(/skeleton/);
  expect(await page.evaluate(() => window.same)).toBe(true);

  // back, to the album and the row that plays
  await page.goBack();
  await page.goBack();
  await expect(page).toHaveURL(/\/projects\/$/);
  await expect(page.locator('[data-riff-tracks] li').nth(1)).toHaveAttribute('aria-current', 'true');
  expect(await page.evaluate(() => window.same)).toBe(true);
});

test('with the Riff out of reach the list goes and the album link stays', async ({ page }) => {
  await page.goto('/projects/');
  await expect(page.locator('[data-riff-tracks]')).toHaveCount(0);
  await expect(page.locator('.work-riff h4 a')).toHaveAttribute('href', `${RIFF}?riff_album=3`);
});
