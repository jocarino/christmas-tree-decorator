// Dev helper: node tests/smoke-shot.mjs <url> <out.png> [js-to-evaluate] [wait-ms]
import { chromium } from '@playwright/test';
const b = await chromium.launch({ executablePath: '/usr/bin/chromium' });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('console', m => m.type() === 'error' && errs.push(m.text())); p.on('pageerror', e => errs.push(String(e)));
await p.goto(process.argv[2] || 'http://localhost:4173');
await p.waitForTimeout(800);
if (process.argv[4]) { console.log(await p.evaluate(process.argv[4])); await p.waitForTimeout(+(process.argv[5] || 1200)); }
await p.screenshot({ path: process.argv[3] || 'shot.png' });
console.log('errors:', errs);
await b.close();
