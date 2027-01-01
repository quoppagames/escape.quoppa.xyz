import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

export const URL_ = process.env.APP_URL ?? 'http://localhost:5199/';
export const SHOTS = path.join(path.dirname(fileURLToPath(import.meta.url)), 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

const isPhone = (w, h) => Math.min(w, h) <= 500;
export const onPhone = (page) => { const { width, height } = page.viewportSize(); return isPhone(width, height); };

export async function open(name, { width = 1920, height = 1080 } = {}) {
  // Chrome now and then hangs while starting, so do not wait long, and try once more.
  const start = () => chromium.launch({ timeout: 20_000, channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--disable-audio-output', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--enable-gpu', '--ignore-gpu-blocklist'] });
  const browser = await start().catch(start);
  // Sizes this small are opened as a real phone, with touch and no mouse.
  const phone = isPhone(width, height);
  const ctx = await browser.newContext({ viewport: { width, height }, ...(phone && { screen: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }), acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage();
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`exception: ${e.message}`));
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });
  page.setDefaultTimeout(8000);
  // Only screenshots wait for animations to finish; the playthrough itself does not.
  const shot = async (n, settleMs = 0) => { await page.waitForTimeout(settleMs); await page.screenshot({ path: path.join(SHOTS, `${name}-${n}.png`) }); };
  const expect = (cond, msg) => { if (!cond) throw new Error(`Expected: ${msg}`); };
  return { browser, page, problems, shot, expect };
}

/** Wait until a shape has stopped moving (camera transition or parallax). */
export async function settle(page, selector) {
  await page.evaluate(async (sel) => {
    let last = '', same = 0;
    for (let i = 0; i < 60 && same < 3; i++) {
      const r = document.querySelector(sel)?.getBoundingClientRect(), now = r ? `${r.x.toFixed(0)},${r.y.toFixed(0)},${r.width.toFixed(0)}` : '';
      same = now && now === last ? same + 1 : 0; last = now;
      await new Promise((f) => setTimeout(f, 50));
    }
  }, selector);
}

/** Real mouse click on the middle of an SVG shape, so hit testing and overlaps are exercised too. */
export async function clickShape(page, selector) {
  await page.waitForSelector(selector, { state: 'attached' });
  await settle(page, selector);
  // Upright on a phone the scene is wider than the screen: swipe until the shape is in the middle.
  if (onPhone(page)) { await page.$eval(selector, (el) => { const r = el.getBoundingClientRect(); for (let p = el.parentElement; p; p = p.parentElement) if (p.scrollWidth > p.clientWidth && getComputedStyle(p).overflowX === 'auto') { p.scrollLeft += r.x + r.width / 2 - innerWidth / 2; break; } }); await settle(page, selector); }
  const pt = await page.$eval(selector, (el) => {
    const svg = el.ownerSVGElement, m = el.getScreenCTM(), pts = [...el.points];
    const at = (x, y) => { const p = svg.createSVGPoint(); p.x = x; p.y = y; return p.matrixTransform(m); };
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    for (const [fx, fy] of [[.5, .5], [.5, .35], [.35, .5], [.65, .5], [.5, .65], [.3, .3], [.7, .7], [.25, .6], [.75, .3]]) {
      const p = at(x0 + (x1 - x0) * fx, y0 + (y1 - y0) * fy);
      if (document.elementFromPoint(p.x, p.y) === el) return { x: p.x, y: p.y };
    }
    return null;
  });
  if (!pt) throw new Error(`${selector} is covered by something else`);
  if (onPhone(page)) return page.touchscreen.tap(pt.x, pt.y);
  await page.mouse.move(pt.x, pt.y, { steps: 4 });
  await settle(page, selector); // parallax follows the pointer
  await page.mouse.click(pt.x, pt.y);
}
export const hot = (page, id) => clickShape(page, `[data-hotspot="${id}"]`);

/** Join two things: drag one onto the other, or on a phone tap one and then the other. */
export async function join(page, one, other) {
  const [a, b] = [one, other].map((id) => page.locator(`[data-item="${id}"]`));
  if (onPhone(page)) { await a.locator('button').first().tap(); await b.locator('button').first().tap(); return; }
  await settle(page, `[data-item="${one}"]`); await settle(page, `[data-item="${other}"]`);
  const p = await a.boundingBox(), q = await b.boundingBox();
  await page.mouse.move(p.x + 30, p.y + 35); await page.mouse.down();
  await page.mouse.move(p.x + 50, p.y + 30, { steps: 5 }); await page.mouse.move(q.x + 30, q.y + 32, { steps: 10 }); await page.mouse.up();
}

/** The full solution, using only what a player can do. */
export async function solveStudy(page, shot = async () => {}) {
  await hot(page, 'door');
  await page.getByTestId('dialogue').waitFor();
  await hot(page, 'ledger');
  await shot('ledger', 500);
  await page.getByLabel('Next page').click(); await shot('ledger-2', 800);
  await page.getByText('Put it down').click();
  await hot(page, 'bookshelf');
  await page.waitForTimeout(500);
  for (const t of ['watch', 'compass', 'knight', 'spectacles']) await clickShape(page, `[data-target="${t}"]`);
  await shot('clutter', 600);
  for (const t of ['magnifier', 'goblet', 'bow']) await clickShape(page, `[data-target="${t}"]`);
  await page.locator('[data-item="brass-bow"]').waitFor({ timeout: 5000 });
  await shot('got-bow', 700);
  await page.getByTestId('nav-right').click();
  await hot(page, 'bench');
  await shot('bench', 900);
  await hot(page, 'steel-bit');
  await page.locator('[data-item="steel-bit"]').waitFor();
  await join(page, 'brass-bow', 'steel-bit');
  await page.locator('[data-item="winding-key"]').waitFor();
  await page.getByTestId('step-back').click();
  await shot('workshop', 900);
  await hot(page, 'clock');
  await page.getByLabel('Hold Winding key').click();
  await hot(page, 'case-door');
  await shot('clock-open', 1700);
  await hot(page, 'cryptex');
  await page.waitForTimeout(500);
  for (const [i, want] of ['sun', 'hourglass', 'eye'].entries()) {
    for (let n = 0; n < 6 && (await page.locator(`[data-ring="${i}"]`).getAttribute('data-symbol')) !== want; n++) { await page.locator(`[data-ring-up="${i}"]`).click(); await page.waitForTimeout(120); }
  }
  await shot('cryptex', 700);
  await page.getByText('Pull the cylinder').click();
  await page.locator('[data-item="cipher-slip"]').waitFor();
  await page.waitForTimeout(500);
  if (onPhone(page)) await page.getByLabel('Hold Slip of paper').tap(); else await page.locator('[data-item="cipher-slip"]').hover();
  await page.locator('[aria-label="Inspect Slip of paper"]:visible').click();
  await shot('inspect', 700);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  await page.getByTestId('step-back').click(); await page.waitForTimeout(900);
  await page.getByTestId('nav-left').click();
  await hot(page, 'painting');
  await hot(page, 'safe-door');
  await page.waitForTimeout(500);
  await page.locator('[data-key="9"]').click(); await page.locator('[data-key="enter"]').click(); // wrong on purpose
  await page.waitForTimeout(1000);
  for (const k of ['1', '8', '5', '3']) await page.locator(`[data-key="${k}"]`).click();
  await shot('keypad', 200);
  await page.locator('[data-key="enter"]').click();
  await shot('safe-open', 2200);
  await hot(page, 'front-door-key');
  await page.locator('[data-item="master-key"]').waitFor();
  await page.getByTestId('step-back').click();
  await page.getByLabel('Hold Front door key').click();
  await hot(page, 'door');
  await shot('door-open', 1300);
  await page.getByTestId('victory').waitFor();
  await shot('victory', 1500);
}

async function turnRings(page, symbols) {
  for (const [i, want] of symbols.entries()) {
    for (let n = 0; n < 8 && (await page.locator(`[data-ring="${i}"]`).getAttribute('data-symbol')) !== want; n++) { await page.locator(`[data-ring-up="${i}"]`).click(); await page.waitForTimeout(120); }
  }
}
async function typeCode(page, code) {
  await page.waitForTimeout(500);
  for (const k of code) await page.locator(`[data-key="${k}"]`).click();
}

/** Close any message first, as a player would when it is in the way, then click. */
export async function act(page, id) {
  const line = page.getByTestId('dialogue');
  if (await line.count()) { await line.first().click().catch(() => {}); await line.first().waitFor({ state: 'detached' }); }
  await hot(page, id);
}

/** The Headmaster's Office, start to finish. */
export async function solvePannimoonj(page, shot = async () => {}, hint = async () => {}) {
  await hint('read all four pages');
  await act(page, 'door'); await page.getByTestId('dialogue').waitFor();
  await act(page, 'notes'); await shot('notes-1', 700);
  for (const n of [2, 3, 4]) { await page.getByLabel('Next page').click(); await shot(`notes-${n}`, 800); }
  await page.getByText('Put it down').click();
  await act(page, 'orb'); await page.locator('[data-item="orb-fragment"]').waitFor(); await shot('orb-taken', 900);
  await page.getByTestId('nav-right').click(); await shot('alcove', 1200);
  await act(page, 'shelves'); await page.waitForTimeout(500); await shot('shelf', 600);
  for (const t of ['boomslang', 'luck', 'lamp-thief']) await clickShape(page, `[data-target="${t}"]`);
  await page.locator('[data-item="broken-lamp-thief"]').waitFor(); await page.waitForTimeout(900);
  await hint('Working Vilakku Thirudan');
  await page.getByLabel('Hold Broken Vilakku Thirudan').click();
  await settle(page, '[data-item="broken-lamp-thief"]'); await settle(page, '[data-item="orb-fragment"]');
  const a = await page.locator('[data-item="broken-lamp-thief"]').boundingBox(), b = await page.locator('[data-item="orb-fragment"]').boundingBox();
  await page.mouse.move(a.x + 30, a.y + 35); await page.mouse.down();
  await page.mouse.move(a.x + 10, a.y + 30, { steps: 5 }); await page.mouse.move(b.x + 30, b.y + 32, { steps: 10 }); await page.mouse.up();
  await page.locator('[data-item="working-lamp-thief"]').waitFor(); await shot('mended', 900);
  await page.getByTestId('nav-left').click(); await page.waitForTimeout(900);
  await page.getByTestId('nav-left').click(); await shot('balcony', 1200);
  await page.getByLabel('Hold Working Vilakku Thirudan').click();
  await act(page, 'window'); await shot('balcony-lit', 1700);
  await hint('lion, eagle, serpent');
  await act(page, 'griffin'); await page.waitForTimeout(500);
  await turnRings(page, ['lion', 'eagle', 'serpent']); await shot('dial', 700);
  await page.getByText('Pull the cylinder').click(); await shot('griffin-open', 2600);
  await act(page, 'wand'); await page.locator('[data-item="thatha-kuchi"]').waitFor(); await page.waitForTimeout(700);
  await hint('SHERBET');
  await page.locator('[data-item="thatha-kuchi"]').hover(); await page.getByLabel('Inspect Thatha Kuchi').click(); await shot('inspect', 800);
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await page.getByTestId('nav-right').click(); await page.waitForTimeout(900);
  await page.getByTestId('nav-right').click(); await page.waitForTimeout(900);
  for (const [i, name] of ['Vial of Boomslang Skin', 'Full Adhirshtam Dropper', 'Thatha Kuchi'].entries()) {
    await page.getByLabel(`Hold ${name}`).click(); await act(page, 'cauldron'); await shot(`brew-${i + 1}`, 1300);
  }
  await act(page, 'code');
  await page.getByTestId('nav-left').click();
  await act(page, 'cabinet'); await typeCode(page, 'SHERBET'); await shot('cabinet-word', 200);
  await page.locator('[data-key="enter"]').click(); await shot('cabinet-open', 2400);
  await act(page, 'cabinet'); await shot('vault', 1200);
  await act(page, 'chest'); await typeCode(page, '9'); await page.locator('[data-key="enter"]').click(); await page.waitForTimeout(1000); // wrong on purpose
  await typeCode(page, '1881'); await page.locator('[data-key="enter"]').click(); await shot('vault-open', 2400);
  await act(page, 'cup');
  await page.getByTestId('victory').waitFor(); await shot('victory', 1500);
}
