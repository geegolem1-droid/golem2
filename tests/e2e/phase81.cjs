'use strict';
// Answers in Golem: the answer itself in italics, the next steps in bold, also while the words come in.
const assert = require('node:assert/strict'), fs = require('node:fs'), H = require('./harness.cjs');
const ANSWER = '*Your poetry portfolio is due Thursday at 3 PM.* Two of the five poems still need a title, and I could not see whether the cover is done.\n\n**Give both poems a title, then open [the portfolio](https://example.com/poems_2_a) and press Submit.**\n\nThe file is called `poems*final*.docx`.';
const TASKS = '*Three things are due this week:*\n\n- *Algebra packet*, tomorrow\n- *Poetry portfolio*, Thursday\n- *French quiz*, Friday\n\n**Start with the packet. It has two pages left.**';
const shot = async (g, name) => { if (process.env.SHOTS) { await g.page.waitForTimeout(400); await g.page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); } };
// How the words really look: slant, weight and whether the font has a real italic.
const look = (page, where) => page.evaluate(sel => { const box = document.querySelector(sel), of = t => [...box.querySelectorAll(t)].map(e => { const s = getComputedStyle(e); return { text: e.textContent, slant: s.fontStyle, weight: +s.fontWeight, ink: s.color, base: +getComputedStyle(e.closest('p,li')).fontWeight }; }); return { em: of('em'), strong: of('strong'), text: box.textContent }; }, where);
const clear = l => { assert.ok(l.em.length && l.strong.length, JSON.stringify(l)); for (const e of l.em) assert.equal(e.slant, 'italic'); for (const e of l.strong) assert.ok(e.weight - e.base >= 200 && e.slant === 'normal', JSON.stringify(e)); };
module.exports = {
  async 'answers: italics for the answer, bold for the next step, in both themes and while the words come in'() {
    const ai = await H.fakeAI((b, n) => ({ text: n === 1 ? ANSWER : TASKS, ...(n === 1 ? { delay: 25 } : {}) })), g = await H.launch({ env: { GOLEM_TEST_FAST: '1' } }), { page } = g; await H.ready(g, ai);
    // Every state of the answer on the way is looked at: no star outside of code may ever show.
    await page.evaluate(() => { window.seenStars = []; window.states = 0; new MutationObserver(() => { const box = document.querySelector('.msg.golem:last-child .md'); if (!box) return; window.states++; const x = box.cloneNode(true); x.querySelectorAll('code').forEach(c => c.remove()); if (/\*|`p/.test(x.textContent.replace(/`[^`]*$/, ''))) window.seenStars.push(x.textContent.slice(-60)); }).observe(document.body, { childList: true, subtree: true, characterData: true }); });
    await page.fill('textarea', 'When is my portfolio due?'); await page.keyboard.press('Enter'); await page.waitForSelector('.msg.golem .md em'); await page.waitForSelector('.msg.golem .md code'); await page.waitForSelector('.msg.golem button[aria-label="Read aloud"]', { state: 'attached' });
    assert.deepEqual(await page.evaluate(() => window.seenStars), []); assert.ok(await page.evaluate(() => window.states) > 5, 'it was looked at on the way'); let l = await look(page, '.msg.golem .md'); clear(l); assert.deepEqual(l.em.map(e => e.text), ['Your poetry portfolio is due Thursday at 3 PM.']); assert.deepEqual(l.strong.map(e => e.text), ['Give both poems a title, then open the portfolio and press Submit.']); assert.match(l.text, /poems\*final\*\.docx/); assert.equal(await page.getAttribute('.msg.golem .md strong a', 'href'), 'https://example.com/poems_2_a');
    assert.ok(await page.evaluate(() => [...document.fonts].some(f => f.family.includes('Source Serif') && f.style === 'italic' && f.status === 'loaded')), 'the real italic, not a slanted copy');
    await page.fill('textarea', 'What is due this week?'); await page.keyboard.press('Enter'); await page.waitForSelector('.msg.golem .md li em'); await page.waitForFunction(() => document.querySelectorAll('.msg.golem .md li').length === 3); await shot(g, 'chat-dark');
    await g.call('prefs:set', { theme: 'light' }); await page.waitForSelector(':root[data-theme=light]'); clear(await look(page, '.msg.golem .md')); await shot(g, 'chat-light');
    // The rule went along, and the notes of a hand-over did not get it: see tests/unit/style.test.cjs.
    assert.match(ai.seen[0].messages[0].content, /\*Italics\* for the answer|between single stars/); assert.deepEqual(g.errors, []); await g.close(); ai.close();
  },
  async 'answers: the same in the Group Chat and in a thread'() {
    const ai = await H.fakeAI(() => ({ text: TASKS })), g = await H.launch({ env: { GOLEM_TEST_FAST: '1' } }), { page } = g; await H.ready(g, ai); await H.open(g, 'group'); await page.waitForSelector('.composer textarea'); await page.fill('.composer textarea', '@Apollo What is due this week?'); await page.keyboard.press('Enter');
    await page.waitForSelector('.gc-bubble .md li em'); clear(await look(page, '.gc-bubble .md')); await shot(g, 'group-dark'); await page.click('.th-line'); await page.waitForSelector('.th-answer .gc-bubble .md em'); clear(await look(page, '.th-answer .gc-bubble .md')); await shot(g, 'thread-dark');
    await g.call('prefs:set', { theme: 'light' }); await page.waitForSelector(':root[data-theme=light]'); await shot(g, 'group-light'); assert.deepEqual(g.errors, []); await g.close(); ai.close();
  }
};
