'use strict';
// Bridge against bots: a whole deal at the table, with the owner's cards played by the mouse, and the game is still there afterwards.
const assert = require('node:assert/strict'), H = require('./harness.cjs');
const shot = async (g, name) => { if (process.env.SHOTS) await g.page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
module.exports = {
  async 'bridge: bid and play a deal against the bots, leave in the middle and go on'() {
    const g = await H.launch(), { page } = g; await H.ready(g); await page.evaluate(() => { localStorage.removeItem('bridge-game'); document.documentElement.classList.add('still'); });
    await H.step('open'); await page.click('#rail >> text=Tools'); await page.click('#sidebar >> text=Investments'); await page.click('.seg >> text="Bridge"'); await page.waitForSelector('.b-hand .bc'); assert.equal(await page.locator('.b-hand .bc').count(), 13, 'only the own cards are open');
    await H.step('bid'); const over = () => page.evaluate(() => JSON.parse(localStorage.getItem('bridge-game') || '{}'));
    let left = false, seen = false, asked = false;
    for (let i = 0; i < 400; i++) {
      const s = await over(); if (s.stage === 'done') { if (s.contract) break; await page.click('text="Next deal"'); continue; } // passed out: the next one
      if (await page.locator('.b-box').count()) {
        if (!asked) { asked = true; await page.hover('.b-box button:not(:disabled) >> nth=1'); await page.waitForFunction(() => /:/.test(document.querySelector('.b-box p').textContent)); await shot(g, 'bridge-bidding'); }
        await page.click('.b-side >> text="Hint"'); await page.click('.b-box button.tip'); continue;
      }
      if (await page.locator('.b-hand button.bc').count()) {
        if (!left && s.tricks.length === 2) { left = true; await H.step('leave and come back'); await page.click('#rail >> text=School'); await page.waitForTimeout(900); const now = await over(); assert.equal(now.trick.length, s.trick.length, 'the bots wait'); await H.open(g, 'invest/bridge'); await page.waitForSelector('.b-hand button.bc'); assert.equal((await over()).tricks.length, 2); }
        if (!seen && s.tricks.length === 3 && s.trick.length) { seen = true; await shot(g, 'bridge-play'); }
        await page.locator('.b-hand button.bc').first().click(); continue;
      }
      await page.waitForTimeout(80);
    }
    await H.step('the end'); await page.waitForSelector('.b-done'); const end = await over(); assert.equal(end.won[0] + end.won[1], 13); assert.equal(await page.locator('.b-all > div').count(), 4); await shot(g, 'bridge-end'); await page.click('.b-done .btn'); await page.waitForSelector('.b-hand .bc'); assert.ok(left); assert.deepEqual(g.errors, []); await g.close();
  },
};
