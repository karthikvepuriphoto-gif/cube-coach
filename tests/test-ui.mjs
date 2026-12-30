import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '/usr/local/lib/pnpm/5/.pnpm/playwright@1.63.0-alpha-2026-08-31/node_modules/playwright/index.mjs';

import { runEntryChecks } from './test-entry.mjs';
import { runSpeedChecks } from './test-speed.mjs';
const args = process.argv.slice(2);
const urlArg = args.find(a => a.startsWith('--url='));
const liveUrl = urlArg ? urlArg.slice(6) : null;
const shotsDir = '/tmp/cube-coach-shots';
fs.mkdirSync(shotsDir, { recursive: true });

// Static file server for local testing
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

function startLocalServer(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const cleanPath = (req.url || '/').split('?')[0];
      let fp = path.join(rootDir, cleanPath === '/' ? 'index.html' : cleanPath);
      if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(fp);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(fp).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, url: `http://127.0.0.1:${server.address().port}/` });
    });
  });
}

let serverObj = null;
let targetUrl = liveUrl;
if (!targetUrl) {
  serverObj = await startLocalServer('/workspace/cube-coach');
  targetUrl = serverObj.url;
}
console.log('Testing URL:', targetUrl);

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl'],
});

let passed = 0;
function ok(cond, msg) {
  assert.ok(cond, msg);
  passed++;
}

async function checkLayoutHealth(page, label) {
  const health = await page.evaluate(() => {
    const docOverflow = document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;
    const textOverflows = [];
    const els = document.querySelectorAll('button, h1, h2, .orient-badge, .stars-pill, .lesson-pill, .move-english, .swatch-btn, .tab-btn, .suggest-link');
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const st = getComputedStyle(el);
      if (st.overflowX === 'auto' || st.overflowX === 'scroll') continue;
      if (el.scrollWidth > el.clientWidth + 3) {
        textOverflows.push({
          tag: el.tagName,
          cls: el.className,
          text: (el.textContent || '').trim().slice(0, 40),
          sw: el.scrollWidth,
          cw: el.clientWidth,
        });
      }
    }
    return { docOverflow, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, textOverflows };
  });
  ok(!health.docOverflow, `[${label}] Horizontal overflow: scrollWidth=${health.sw} > clientWidth=${health.cw}`);
  ok(health.textOverflows.length === 0, `[${label}] Text overflow in elements: ${JSON.stringify(health.textOverflows.slice(0, 5))}`);
}

try {
  // 1. Multi-viewport layout & zero-error check across all 3 tabs
  const viewports = [
    { name: 'iphone-portrait',  width: 390,  height: 844,  hasTouch: true, isMobile: true },
    { name: 'iphone-landscape', width: 844,  height: 390,  hasTouch: true, isMobile: true },
    { name: 'ipad-portrait',    width: 820,  height: 1180, hasTouch: true, isMobile: false },
    { name: 'ipad-landscape',   width: 1180, height: 820,  hasTouch: true, isMobile: false },
    { name: 'desktop',          width: 1440, height: 900,  hasTouch: false, isMobile: false },
  ];

  for (const vp of viewports) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.hasTouch, isMobile: vp.isMobile });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    page.on('requestfailed', req => {
      if (!req.url().includes('jotform')) errors.push('reqfail: ' + req.url());
    });

    await page.goto(targetUrl, { waitUntil: 'networkidle' });
    await page.waitForTimeout(450);

    // Check Solver tab
    await checkLayoutHealth(page, `${vp.name}:solver`);
    if (vp.name === 'ipad-landscape' || vp.name === 'iphone-portrait') {
      await page.screenshot({ path: `${shotsDir}/${vp.name}-solver.png` });
    }

    // Check Learn tab
    await page.click('#tab-learn');
    await page.waitForTimeout(350);
    await checkLayoutHealth(page, `${vp.name}:learn`);
    if (vp.name === 'ipad-landscape' || vp.name === 'iphone-portrait') {
      await page.screenshot({ path: `${shotsDir}/${vp.name}-learn.png` });
    }

    // Check Practice tab
    await page.click('#tab-practice');
    await page.waitForTimeout(350);
    await checkLayoutHealth(page, `${vp.name}:practice`);
    if (vp.name === 'ipad-landscape' || vp.name === 'iphone-portrait') {
      await page.screenshot({ path: `${shotsDir}/${vp.name}-practice.png` });
    }

    ok(errors.length === 0, `[${vp.name}] Errors: ${errors.join(' | ')}`);
    await ctx.close();
  }
  console.log('1. All 5 viewports passed layout, overflow & zero-error checks!');

  // 2. Full Functional E2E Walkthrough on iPad Landscape
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));

  await page.goto(targetUrl, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);

  // Check Jotform footer link
  const jotHref = await page.getAttribute('.suggest-link', 'href');
  ok(jotHref === 'https://form.jotform.com/263617171599064', 'Jotform link mismatch: ' + jotHref);

  // Test invalid state rejection via sticker painting
  await page.click('#btnPaletteToggle');
  await page.click('.swatch-btn[data-color="R"]');
  await page.click('#cubeNet .sticker-cell:not(.locked)');
  await page.click('#btnPaletteToggle');
  await page.click('#btnSolve');
  await page.waitForTimeout(150);
  const errVisible = await page.isVisible('#solverError');
  const errText = await page.textContent('#solverError');
  ok(errVisible && /9 stickers/i.test(errText), 'Expected color count error, got: ' + errText);

  // 3x3 Random Scramble -> Fastest Kociemba Solve
  await page.click('#btnScrambleInput');
  await page.click('#btnSolve');
  await page.waitForSelector('#solutionCard:not(.hidden)', { timeout: 15000 });
  const kocTitle = await page.textContent('#solutionTitle');
  const kocCount = await page.locator('#solutionMoveCards .move-chip-btn').count();
  ok(kocTitle.includes('Kociemba') && kocCount > 0 && kocCount <= 25, `3x3 Kociemba solve unexpected: ${kocTitle} (${kocCount} moves)`);

  // Step forward & back
  await page.click('#solNext');
  await page.waitForTimeout(380);
  const step1Text = await page.textContent('#currentMoveStep');
  ok(step1Text.includes('Step 1 of'), 'Expected Step 1, got: ' + step1Text);
  await page.screenshot({ path: `${shotsDir}/ipad-solver-solved-3x3.png` });

  await page.click('#solBack');
  await page.waitForTimeout(320);

  // 3x3 Beginner Method Solve
  await page.click('#methodBeginner');
  await page.click('#btnSolve');
  await page.waitForSelector('#beginnerStagePills:not(.hidden)', { timeout: 10000 });
  const stageCount = await page.locator('#beginnerStagePills .stage-pill').count();
  ok(stageCount >= 1, 'Expected beginner stage pills, got ' + stageCount);
  console.log(`2. 3x3 Solver passed (Kociemba ${kocCount} moves, Beginner ${stageCount} stages)`);

  // Switch to 2x2 -> Scramble -> Optimal Solve (<=11) & Beginner Solve
  await page.click('.size-btn[data-size="2"]');
  await page.waitForTimeout(250);
  await page.click('#methodOptimal');
  await page.click('#btnScrambleInput');
  await page.click('#btnSolve');
  await page.waitForSelector('#solutionCard:not(.hidden)', { timeout: 5000 });
  const opt2Count = await page.locator('#solutionMoveCards .move-chip-btn').count();
  ok(opt2Count > 0 && opt2Count <= 11, `2x2 Optimal expected <=11 moves, got ${opt2Count}`);

  await page.click('#methodBeginner');
  await page.click('#btnSolve');
  await page.waitForSelector('#beginnerStagePills:not(.hidden)', { timeout: 5000 });
  const beg2Stages = await page.locator('#beginnerStagePills .stage-pill').count();
  ok(beg2Stages >= 1, 'Expected 2x2 beginner stage pills');
  console.log(`3. 2x2 Solver passed (Optimal ${opt2Count} moves, Beginner ${beg2Stages} stages)`);

  // Learn Tab — 2x2 (all 4 lessons demo + Try It!)
  await page.click('#tab-learn');
  await page.waitForTimeout(300);
  const pills2 = await page.locator('#lessonStrip .lesson-pill-card').count();
  ok(pills2 === 4, 'Expected 4 2x2 lessons, got ' + pills2);
  for (let i = 0; i < pills2; i++) {
    await page.locator('#lessonStrip .lesson-pill-card').nth(i).click();
    await page.waitForTimeout(100);
    await page.click('#demoStep');
    await page.waitForTimeout(120);
  }
  // Complete 2x2 Lesson 1 Try It!
  await page.locator('#lessonStrip .lesson-pill-card').nth(0).click();
  await page.click('#lmodePractice');
  await page.waitForTimeout(150);
  for (const mv of ['R', 'U', "R'", "U'"]) {
    await page.click(`#learnKeypad .key-btn[data-mv="${mv}"]`);
    await page.waitForTimeout(260);
  }
  const fb2 = await page.textContent('#tryFeedback');
  ok(/Nailed it/i.test(fb2), '2x2 Try It completion feedback mismatch: ' + fb2);

  // Learn Tab — 3x3 (all 8 lessons demo + Try It! on Sune)
  await page.click('.size-btn[data-size="3"]');
  await page.waitForTimeout(250);
  const pills3 = await page.locator('#lessonStrip .lesson-pill-card').count();
  ok(pills3 === 8, 'Expected 8 3x3 lessons, got ' + pills3);
  for (let i = 0; i < pills3; i++) {
    await page.locator('#lessonStrip .lesson-pill-card').nth(i).click();
    await page.waitForTimeout(100);
    await page.click('#demoStep');
    await page.waitForTimeout(120);
  }
  // Complete Lesson 6 (Sune) Try It!
  await page.locator('#lessonStrip .lesson-pill-card').nth(5).click();
  await page.click('#lmodePractice');
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${shotsDir}/ipad-learn-tryit.png` });
  for (const mv of ['R', 'U', "R'", 'U', 'R', 'U2', "R'"]) {
    await page.click(`#learnKeypad .key-btn[data-mv="${mv}"]`);
    await page.waitForTimeout(380);
  }
  await page.waitForTimeout(250);
  const fb3 = await page.textContent('#tryFeedback');
  ok(/Sune Master/i.test(fb3), '3x3 Sune Try It badge mismatch: ' + fb3);
  const starsText = await page.textContent('#starsCount');
  ok(starsText === '2/12', 'Expected 2/12 stars, got ' + starsText);
  console.log('4. Learn tab passed (all 12 lessons demoed + 2 Try It! badges earned & persisted)');

  // Practice Tab — Scramble + Move + Undo + Timer
  await page.click('#tab-practice');
  await page.waitForTimeout(300);
  await page.click('#btnNewScramble');
  await page.click('#btnApplyScramble');
  await page.click('#practiceKeypad .key-btn[data-mv="R"]');
  await page.waitForTimeout(220);
  await page.click('#pracUndo');
  await page.waitForTimeout(220);

  await page.click('#timerPad');
  await page.waitForTimeout(350);
  await page.click('#timerPad');
  await page.waitForTimeout(100);
  const solveCount = await page.textContent('#statCount');
  ok(solveCount === '1', 'Expected 1 recorded solve, got ' + solveCount);
  await page.screenshot({ path: `${shotsDir}/ipad-practice-timed.png` });
  console.log('5. Practice tab passed (scramble, virtual cube, undo, timer)');

  ok(errors.length === 0, 'E2E errors: ' + errors.join(' | '));
  await ctx.close();
  await runSpeedChecks({browser,targetUrl,ok,checkLayoutHealth,shotsDir});
  await runEntryChecks({browser,targetUrl,ok,checkLayoutHealth,shotsDir});
  console.log(`ALL PLAYWRIGHT UI TESTS PASSED! (${passed} assertions)`);
} finally {
  await browser.close();
  if (serverObj) serverObj.server.close();
}
