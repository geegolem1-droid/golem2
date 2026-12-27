'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeSpec, executableName, SHAPES } = require('../../src/main/blender/blender.cjs');
const { Team, DEPTS } = require('../../src/main/agents/team.cjs');

test('Blender scene requests are normalized and bounded', () => {
  const spec = normalizeSpec({ title: '  Space scene! ', objects: [{ name: 'Planet 1', shape: 'sphere', color: '#abcdef', start: [0, 0, 0], end: [2, 0, 1] }] });
  assert.equal(spec.title, 'Space scene');
  assert.equal(spec.seconds, 4);
  assert.equal(spec.fps, 24);
  assert.equal(spec.objects[0].shape, 'sphere');
  assert.deepEqual(spec.objects[0].scale, [1, 1, 1]);
  assert.equal(SHAPES.has('torus'), true);
});
test('Blender scene validation rejects unsafe or excessive specifications', () => {
  const object = { name: 'Cube', shape: 'cube', color: '#ffffff', start: [0, 0, 0], end: [0, 0, 0] };
  assert.throws(() => normalizeSpec({ objects: [] }), /1–12/);
  assert.throws(() => normalizeSpec({ seconds: 21, objects: [object] }), /1–20/);
  assert.throws(() => normalizeSpec({ fps: 25, objects: [object] }), /24, 30 or 60/);
  assert.throws(() => normalizeSpec({ objects: [{ ...object, shape: 'script' }] }), /primitive shape/);
  assert.throws(() => normalizeSpec({ objects: [{ ...object, start: [0, 0] }] }), /three sensible numbers/);
  assert.throws(() => normalizeSpec({ objects: [{ ...object, scale: [0, 1, 1] }] }), /positive/);
  assert.throws(() => normalizeSpec({ objects: [object, object] }), /unique/);
});
test('only Blender executable names are accepted', () => {
  assert.equal(executableName('C:\\Program Files\\Blender Foundation\\Blender 4.5\\blender.exe'), true);
  assert.equal(executableName('/usr/bin/blender'), true);
  assert.equal(executableName('/tmp/evil.exe'), false);
});
test('Animation Agent is a Development team member and can use Blender actions', () => {
  const store = { get: (key, fallback) => key === 'agents' || key === 'projects' ? [] : fallback, set() {}, update() {} };
  const chats = { live: new Map(), remove() {} };
  const team = new Team({ store, chats, audit: { add() {} }, permissions: { pending: () => [] }, ai: {} });
  const agent = team.list().find(x => x.id === 'animation');
  assert.ok(agent);
  assert.equal(agent.dept, 'development');
  assert.equal(agent.tools.test('blender_create_animation'), true);
  assert.equal(DEPTS.development.name, 'Development');
});
