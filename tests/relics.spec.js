const { test, expect } = require('@playwright/test');

// Old addresses are repaired, never dropped: every page the sitemap
// names still answers, and so do the feeds and the redirects.
test('every address still answers', async ({ request }) => {
  const xml = await (await request.get('/sitemap.xml')).text();
  const paths = [...xml.matchAll(/<loc>https?:\/\/[^/]+([^<]*)<\/loc>/g)].map((m) => m[1]);
  expect(paths.length).toBeGreaterThan(10);
  paths.push('/feed.xml', '/atom.xml', '/archive/', '/blog/', '/read-ukrainian/', '/read-ukrainian/privacy/');

  const broken = [];
  for (const path of paths) {
    const res = await request.get(path);
    if (res.status() !== 200) broken.push(`${res.status()} ${path}`);
  }
  expect(broken).toEqual([]);
});

// An app's store listing names its help and privacy pages, and is slow to
// change: where an app's pages have moved, the first addresses lead to them.
test('an app\'s first addresses lead to its pages', async ({ request }) => {
  const moved = {
    '/read-ukrainian/': '/apps/read-ukrainian/',
    '/read-ukrainian/privacy/': '/apps/read-ukrainian/privacy/',
  };
  for (const [first, now] of Object.entries(moved)) {
    const html = await (await request.get(first)).text();
    expect(html, first).toMatch(new RegExp(`http-equiv="refresh" content="0; url=https?://[^/"]+${now}"`));
    expect((await request.get(now)).status(), now).toBe(200);
  }
});
