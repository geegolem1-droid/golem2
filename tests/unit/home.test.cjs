'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const load = f => import(pathToFileURL(path.join(__dirname, '../../src/renderer/shell/js', f)));
// A Saturday at 2:10 in the afternoon, wherever this runs
const NOW = new Date(2026, 11, 26, 14, 10), DAY = '2026-12-26';
const day = more => ({ date: DAY, training: [{ time: 'Morning', what: 'Shooting', done: false }, { time: '15:30', what: 'Wall ball', done: false }, { time: '9:00 AM', what: 'Lift', done: false }, { time: 'Today', what: 'Pack', done: false }], events: [], assignments: [], ...more });

test('home: times in words and numbers find their place in the day', async () => {
  const { minutesOf } = await load('home.js'); assert.equal(minutesOf('15:30'), 930); assert.equal(minutesOf('3:30 PM'), 930); assert.equal(minutesOf('12:05 AM'), 5); assert.equal(minutesOf('12:30 PM'), 750); assert.equal(minutesOf('Morning'), 480); assert.equal(minutesOf('After school'), 930); assert.equal(minutesOf('Evening'), 1080); assert.equal(minutesOf(''), -1); assert.equal(minutesOf('Sometime'), -1);
});
test('home: today is one list in order, without the same thing twice and without yesterday', async () => {
  const { todayRows } = await load('home.js'), rows = todayRows(day({ events: [{ day: DAY, at24: '10:00', title: 'JV practice' }, { day: DAY, at24: '15:30', title: '🥍 Wall ball' }, { day: '2026-12-27', at24: '08:00', title: 'Flight' }] }), NOW);
  assert.deepEqual(rows.map(r => r.what), ['Pack', 'Shooting', 'Lift', 'JV practice', 'Wall ball']); assert.deepEqual(rows.map(r => r.past), [false, false, true, true, false]);
  assert.deepEqual(todayRows(day({ date: '2026-12-25' }), NOW), []); assert.deepEqual(todayRows(null, NOW), []);
});
test('home: a question comes before work, late work before the next practice, and nothing is made up', async () => {
  const { firstThing } = await load('home.js'), due = (title, d) => ({ id: title, title, course: 'English', due: d }), real = Date; // the words for a day come from the clock of the PC
  global.Date = class extends real { constructor(...a) { super(...(a.length ? a : [NOW])); } static now() { return +NOW; } };
  try {
    const work = [due('Lab', '2026-12-30T23:59'), due('Essay', '2026-12-26T23:59'), due('Quiz', '2026-12-26T09:00')], today = day({ assignments: work });
    assert.deepEqual(firstThing({ approvals: [{ title: 'Send the email' }, {}], today }, NOW), { kind: 'ok', title: 'Send the email', about: 'Waits for your OK, with 1 more' });
    assert.deepEqual(firstThing({ today }, NOW), { kind: 'work', id: 'Quiz', title: 'Quiz', late: true, about: 'English, was due today at 9:00 AM' });
    assert.equal(firstThing({ today: day({ assignments: [work[1]] }) }, NOW).about, 'English, due today');
    assert.deepEqual(firstThing({ today: day({ assignments: [work[0]] }) }, NOW), { kind: 'next', title: 'Wall ball', about: 'Today at 3:30 PM' });
    assert.equal(firstThing({ today: day({ training: [], assignments: [work[0]] }) }, NOW).title, 'Lab'); assert.equal(firstThing({ today: day({ training: [] }) }, NOW), null); assert.equal(firstThing({ today: null }, NOW), null);
  } finally { global.Date = real; }
});
test('unlocking: every big asteroid is at its mark at the hit, comes from outside, and the pieces leave the window', async () => {
  const { aim, flight, rocks } = await load('shower.js');
  for (const H of [560, 920, 1400]) for (const to of [{ x: 720, y: H * 0.42 }, { x: 720, y: H * 0.55 }]) for (const hit of [300, 540]) {
    assert.deepEqual(aim(to, hit, H, hit), to); assert.ok(aim(to, hit, H, 0).y < -44, 'starts above the window'); assert.ok(aim(to, hit, H, hit + 300).y > to.y, 'goes on after the hit');
    for (const R of [() => 0, () => 0.5, () => 0.999]) { const f = flight({ x: to.x + 60, y: to.y }, to, H, R); assert.equal(f[0].transform, 'translate(0.0px,0.0px) rotate(0.0deg)'); assert.equal(f[0].opacity, 1); assert.equal(f.at(-1).opacity, 0); const [, , y] = f.at(-1).transform.match(/translate\((.+?)px,(.+?)px/); assert.ok(to.y + +y > H * 0.95, `${H}: ${y}`); }
  }
  assert.equal(rocks(30).length, 30);
});
