#!/usr/bin/env node

// Regenerates docs/<theme>/thumbnail.png for every theme from
// build/html/thumbnail.html, at 1000x600.
//
// Playwright is not a dependency of this package. Install it first:
//   npm install --no-save playwright && npx playwright install chromium
// Then run:
//   node build/thumbnails.js [theme...]

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { template } = require('lodash');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const api = JSON.parse(fs.readFileSync(path.join(root, 'docs/api/6.json'), 'utf8'));
const render = template(fs.readFileSync(path.join(__dirname, 'html/thumbnail.html'), 'utf8'));
const only = process.argv.slice(2);

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 500, height: 300 },
    deviceScaleFactor: 2
  });

  for (const theme of api.themes) {
    const slug = theme.name.toLowerCase();

    if (only.length > 0 && !only.includes(slug)) {
      continue;
    }

    const file = path.join(root, 'docs', slug, '_thumbnail.html');

    fs.writeFileSync(file, render({
      name: theme.name,
      description: theme.description,
      css: `../6/${slug}/bootstrap.css`
    }));

    await page.goto(`file://${file}`, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);

    // Shrink the nav and the button row of themes whose type or padding is
    // too wide for the frame.
    await page.evaluate(() => {
      const fit = (selector, available) => {
        const element = document.querySelector(selector);
        const scale = Math.min(1, available / element.scrollWidth);

        element.style.transform = `scale(${scale})`;
      };

      fit('.thumbnail-buttons', 468);
      fit('.navbar-nav', 480 - document.querySelector('.navbar-nav').getBoundingClientRect().left);
    });
    await page.screenshot({ path: path.join(root, 'docs', slug, 'thumbnail.png') });
    fs.unlinkSync(file);
    console.log(`File docs/${slug}/thumbnail.png created.`);
  }

  await browser.close();
})();
