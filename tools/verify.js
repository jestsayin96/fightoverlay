#!/usr/bin/env node
/* Does the overlay actually still work?
 *
 * A syntax check is not enough. On 2026-11-06 a bad edit left `col` and `w`
 * undefined in lineGoal; the file parsed, every sprite still walked about,
 * and a screenshot looked fine - but nobody ever reached an opponent, so
 * nothing died. The frame loop wraps step() in a try/catch on purpose, so
 * a live stream never hard-crashes, which also means a fatal bug reports
 * zero page errors. That build was committed and pushed.
 *
 * The cheapest proof the thing works is that monsters die. Run this before
 * committing anything that touches movement, pairing, goals or rendering.
 *
 *   node tools/verify.js            # 30s, exits non-zero on failure
 *   node tools/verify.js --seconds 60
 */
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const arg = (k, d) => { const i = process.argv.indexOf(k);
                        return i > -1 ? Number(process.argv[i+1]) : d; };
const SECONDS = arg('--seconds', 30);
const fileArg = (() => { const i = process.argv.indexOf('--file');
                         return i > -1 ? process.argv[i+1] : null; })();
const FILE = 'file://' + (fileArg ? path.resolve(fileArg)
                                  : path.resolve(__dirname, '..', 'index.html'));


/* ---- Battle Game (game.html) -------------------------------------------------
 * Runs only when game.html sits next to the overlay being checked. It exercises the
 * viewer mechanics with simulated TikTok events in BOTH aspects, the WebSocket bridge
 * end to end, and the ?mode=game hand-off from index.html. The OBS checks above are
 * unchanged and still decide their own result. */
async function gameChecks(browser, indexFile) {
  const dir = path.dirname(indexFile), gameHtml = path.join(dir, 'game.html');
  if (!fs.existsSync(gameHtml)) { console.log('\n(game.html not found beside the overlay - game checks skipped)'); return true; }
  console.log('\nBattle Game');
  let ok = true;
  const say = (name, pass, detail) => { console.log((pass ? 'ok   ' : 'FAIL ') + name.padEnd(40) + detail); if (!pass) ok = false; };
  const idxBuild = (fs.readFileSync(indexFile, 'utf8').match(/const BUILD_ID = "([^"]+)"/) || [])[1];

  for (const aspect of ['vertical', 'landscape']) {
    const pg = await browser.newPage({ viewport: aspect === 'vertical' ? { width: 540, height: 960 } : { width: 960, height: 540 } });
    const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.goto('file://' + gameHtml + '?aspect=' + aspect + '&connect=0&start=1&sim=0&bots=1');
    await pg.waitForTimeout(2500);
    const r = await pg.evaluate(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const U = n => ({ id: 'v:' + n, name: n }), ev = o => JV.event(o), S = JV.S;
      const hero = n => JV.viewerFor(U(n)).hero;
      ev({ type: 'chat', user: U('Ann'), text: '!join' }); ev({ type: 'chat', user: U('Bo'), text: 'hi all' });
      ev({ type: 'chat', user: U('Cy'), text: '!red' }); ev({ type: 'chat', user: U('Cy'), text: '!mage' });
      ev({ type: 'chat', user: U('Di'), text: '!blue' }); ev({ type: 'chat', user: U('Di'), text: '!druid' });
      await sleep(1200);
      const joined = ['Ann', 'Bo', 'Cy', 'Di'].filter(n => { const h = hero(n); return h && h.alive; }).length;
      const cy = JV.viewerFor(U('Cy')), di = JV.viewerFor(U('Di'));
      ev({ type: 'like', user: U('Ann'), likeCount: 45 });
      ev({ type: 'follow', user: U('Bo') }); ev({ type: 'share', user: U('Cy') });
      await sleep(1500);
      const elites = S.units.filter(u => u.elite && u.alive).length, supp = JV.viewerFor(U('Ann')).support;
      const lv0 = hero('Ann').lvl;
      ev({ type: 'gift', user: U('Ann'), giftName: 'Rose', diamonds: 1, repeat: 10 });
      await sleep(500);
      const h = hero('Ann'), rose = { dl: h.lvl - lv0, full: h.hp >= h.max - 0.01 };
      ev({ type: 'gift', user: U('Bo'), giftName: 'Doughnut', diamonds: 30, repeat: 1 });
      await sleep(800);
      const champs = S.units.filter(u => u.kind === 'champ' && u.alive).length;
      ev({ type: 'gift', user: U('Cy'), giftName: 'Galaxy', diamonds: 1000, repeat: 1 });
      await sleep(900);
      const boss = S.boss && S.boss.alive ? { max: S.boss.max, hid: !!(cy.hero && cy.hero.hidden) } : null;
      S.speed = 4;
      let frames = 0, raf = 0; const t0 = performance.now(); const tick = () => { raf++; if (performance.now() - t0 < 5000) requestAnimationFrame(tick); }; requestAnimationFrame(tick);
      await sleep(5000);
      return { W: JV.L.W, H: JV.L.H, joined, cyTeam: cy.team, cyCls: cy.cls, diTeam: di.team, diCls: di.cls, elites, supp, rose, champs, boss,
               deaths: S.deaths, fps: raf / 5, err: window.__jvErr || null, build: JV.BUILD, units: S.units.length };
    });
    const tag = ' [' + aspect + ']';
    const want = aspect === 'vertical' ? [1080, 1920] : [1920, 1080];
    say('canvas size' + tag, r.W === want[0] && r.H === want[1], r.W + 'x' + r.H);
    say('chat/join spawns heroes' + tag, r.joined === 4, r.joined + '/4');
    say('!red/!blue + class swap' + tag, r.cyTeam === 1 && r.cyCls === 'mage' && r.diTeam === 0 && r.diCls === 'druid', 'cy ' + r.cyTeam + '/' + r.cyCls + ' di ' + r.diTeam + '/' + r.diCls);
    say('likes + follow + share' + tag, r.supp > 0 && r.elites >= 3, 'support ' + Math.round(r.supp) + ', ' + r.elites + ' elites');
    say('1-coin: heal + levels' + tag, r.rose.dl >= 10 && r.rose.full, '+' + r.rose.dl + ' lv, full hp ' + r.rose.full);
    say('mid gift: champion' + tag, r.champs >= 1, r.champs + ' champion(s)');
    say('100+ coins: titan boss' + tag, !!r.boss && r.boss.hid, r.boss ? Math.round(r.boss.max) + ' hp' : 'none');
    say('units fight and die' + tag, r.deaths > 0, r.deaths + ' deaths');
    say('no errors' + tag, !r.err && errs.length === 0, r.err || errs[0] || 'none');
    say('frame rate' + tag, r.fps >= 20, r.fps.toFixed(1) + ' fps');
    if (aspect === 'vertical') say('BUILD matches index.html', r.build === idxBuild, r.build + ' vs ' + idxBuild);
    await pg.close();
  }

  // bridge -> game, end to end (fake feed from the bridge's own --demo mode)
  const bridge = path.resolve(dir, 'tools', 'tiktok-bridge.js');
  if (fs.existsSync(bridge)) {
    const port = 21397 + (process.pid % 200);
    const child = spawn(process.execPath, [bridge, '--demo', '--quiet', '--port', String(port)], { stdio: 'ignore' });
    await new Promise(r => setTimeout(r, 900));
    const pg = await browser.newPage({ viewport: { width: 540, height: 960 } });
    await pg.goto('file://' + gameHtml + '?aspect=vertical&ws=ws://localhost:' + port + '&start=1&sim=0');
    await pg.waitForTimeout(4500);
    const b = await pg.evaluate(() => ({ conn: JV.S.conn, ev: JV.S.evCount, err: window.__jvErr || null }));
    say('bridge feeds the game', b.conn === 'live' && b.ev > 0 && !b.err, b.conn + ', ' + b.ev + ' events');
    await pg.close(); child.kill();
  }

  // ?mode=game on index.html hands off to the game and never boots the OBS overlay
  const pg = await browser.newPage({ viewport: { width: 540, height: 960 } });
  await pg.goto('file://' + indexFile + '?mode=game&connect=0&sim=0&start=1');
  await pg.waitForTimeout(2500);
  const h = await pg.evaluate(() => ({ page: location.pathname.split('/').pop(), game: typeof JV !== 'undefined', obs: typeof V !== 'undefined' }));
  say('?mode=game hand-off', h.page === 'game.html' && h.game && !h.obs, h.page + (h.obs ? ' (OBS booted!)' : ''));
  await pg.close();
  return ok;
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(e.message));

  await page.goto(FILE);
  await page.waitForTimeout(2500);

  const booted = await page.evaluate(() => typeof V !== 'undefined' && !!document.querySelector('canvas'));
  if (!booted) { console.error('FAIL  overlay did not boot'); await browser.close(); process.exit(1); }

  await page.evaluate(() => {
    const s = document.getElementById('setup'); if (s) s.style.display = 'none';
    for (let i = 0; i < 12; i++) joinHero('verify' + i);
  });

  /* v2 unit sheets load the first time a unit appears (see ensureSet in
     index.html), and decoding ~0.5MB PNGs costs frames. Let the first wave of
     units load before timing, so this measures steady-state frame rate rather
     than first-appearance cost. */
  await page.waitForTimeout(12000);

  const r = await page.evaluate(sec => new Promise(res => {
    let frames = 0, fighting = 0, ents = 0;
    const iv = setInterval(() => {
      frames++;
      const live = V.ents.filter(e => e.alive && !e.isBoss);
      ents += live.length;
      for (const e of live) if (e.state === 'fight' || e.swing > 0) fighting++;
    }, 16);
    let raf = 0; const t0 = performance.now();
    const tick = () => { raf++; if (performance.now() - t0 < sec * 1000) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    setTimeout(() => { clearInterval(iv); res({
      slain: V.slain,
      fightingPct: +(100 * fighting / Math.max(1, ents)).toFixed(1),
      fps: +(raf / sec).toFixed(1),
      entities: V.ents.length,
      jvErr: window.__jvErr || null }); }, sec * 1000);
  }), SECONDS);

  /* The fps reading sits close to its floor on a busy 2-core box and one slow
     second can fail a good build. A genuinely slow build stays slow, so re-time
     once and keep the better reading. */
  if (r.fps < 35) {
    const again = await page.evaluate(() => new Promise(res => {
      let raf = 0; const t0 = performance.now();
      const tick = () => { raf++; if (performance.now() - t0 < 6000) requestAnimationFrame(tick); else res(raf / 6); };
      requestAnimationFrame(tick);
    }));
    r.fps = Math.max(r.fps, +again.toFixed(1));
  }

  // Everything here has actually been wrong at least once.
  const checks = [
    ['no internal error',   !r.jvErr,            r.jvErr || 'none'],
    ['no page errors',      pageErrors.length===0, pageErrors[0] || 'none'],
    ['monsters die',        r.slain > 0,         r.slain + ' slain'],
    /* was > 15 when there were 0.8 monsters per hero. At the 3:1 ratio two of every three monsters are queueing or marching in at any moment, so a healthy field sits near 10-16%. */
    ['fighters engage',     r.fightingPct > 7,   r.fightingPct + '%'],
    /* was 45. The painted art_v2 sprites cost ~8 fps in this headless software
       renderer (JS time per frame is unchanged: it is raster work a GPU does
       for free in OBS), so 45 no longer separated "fine" from "broken".
       35 still catches a real regression. Baseline pixel art here: ~50. */
    ['frame rate holds',    r.fps >= 35,         r.fps + ' fps'],
    ['entities populated',  r.entities > 5,      r.entities + ' entities'],
  ];
  let ok = true;
  for (const [name, pass, detail] of checks){
    console.log((pass ? 'ok   ' : 'FAIL ') + name.padEnd(22) + detail);
    if (!pass) ok = false;
  }
  if (!process.argv.includes('--no-game')) { const gOk = await gameChecks(browser, FILE.replace(/^file:\/\//, '')); ok = ok && gOk; }
  await browser.close();
  console.log(ok ? '\nVERIFY PASSED' : '\nVERIFY FAILED');
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error('verify crashed:', e.message); process.exit(1); });
