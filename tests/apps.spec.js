const { test, expect } = require('@playwright/test');

// An app's help and privacy pages stand under /apps/, a folder to an app:
// the help page at its head and the privacy page beneath it, as the app's
// own project keeps them. What could break: an app's pages left at the top
// of the site, where Read Ukrainian's first stood; a page with no pair; a
// link between the two that leads nowhere.

async function addresses(request) {
  const xml = await (await request.get('/sitemap.xml')).text();
  return [...xml.matchAll(/<loc>https?:\/\/[^/]+([^<]*)<\/loc>/g)].map((m) => m[1]);
}

const appsIn = (paths) => [...new Set(paths.filter((p) => p.startsWith('/apps/')).map((p) => p.split('/')[2]))];

test('every app has a help page and a privacy page, and no other', async ({ request }) => {
  const paths = await addresses(request);
  const apps = appsIn(paths);
  expect(apps.length).toBeGreaterThan(0);
  for (const app of apps) {
    const its = paths.filter((p) => p.startsWith(`/apps/${app}/`)).sort();
    expect(its, app).toEqual([`/apps/${app}/`, `/apps/${app}/privacy/`]);
  }
});

test('an app\'s help page and its privacy page lead to each other', async ({ request }) => {
  for (const app of appsIn(await addresses(request))) {
    const help = await (await request.get(`/apps/${app}/`)).text();
    expect(help, app).toMatch(/<title>[^<]+: help<\/title>/);
    expect(help, app).toContain('<link rel="stylesheet" href="style.css">');
    expect(help, app).toContain('<a href="privacy/">');

    const privacy = await (await request.get(`/apps/${app}/privacy/`)).text();
    expect(privacy, app).toMatch(/<title>[^<]+: privacy<\/title>/);
    expect(privacy, app).toContain('<link rel="stylesheet" href="../style.css">');
    expect(privacy, app).toContain('<a href="../">');

    expect((await request.get(`/apps/${app}/style.css`)).status(), app).toBe(200);
  }
});

// (an app's page is known by its address ending in /privacy/, or by its
//  title: the app's name, then ": help" or ": privacy")
test('no app\'s page stands outside /apps/', async ({ request }) => {
  const astray = [];
  for (const path of (await addresses(request)).filter((p) => !p.startsWith('/apps/'))) {
    const html = await (await request.get(path)).text();
    if (/\/privacy\/$/.test(path) || /<title>[^<]+: (help|privacy)<\/title>/.test(html)) astray.push(path);
  }
  expect(astray).toEqual([]);
});
