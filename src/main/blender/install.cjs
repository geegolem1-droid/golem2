'use strict';
const { s } = require('../core/schema.cjs');
const { Blender } = require('./blender.cjs');

function install({ core, on, ui, app }) {
  const blender = core.blender = new Blender({ store: core.store, app, ui, audit: core.audit });
  on('blender:get', s.none(), () => blender.status());
  on('blender:choose', s.none(), () => blender.choose());

  const vector = s.arr(s.num({ min: -100, max: 100 }), { max: 3 });\n  const scale = s.arr(s.num({ min: 0.01, max: 20 }), { max: 3, optional: true });
  const object = s.obj({
    name: s.str({ min: 1, max: 48 }),
    shape: s.str({ enum: ['cube', 'sphere', 'cylinder', 'cone', 'torus'] }),
    color: s.str({ max: 7, optional: true }),
    start: vector,
    end: vector,
    scale: s.arr(s.num({ min: 0.01, max: 20 }), { max: 3, optional: true })
  });
  core.actions.add({
    id: 'blender_status', title: 'Check Blender', scope: 'golem', level: 1, untrusted: true, use: ['chat'],
    about: 'Check whether Blender is installed and connected on this PC, and report its version. Use before assigning or starting a Blender task.',
    input: s.obj({}), run: async () => blender.status()
  }).add({
    id: 'blender_create_animation', title: 'Create a Blender animation', scope: 'golem', level: 3, use: ['chat'],
    about: 'Create a bounded 3D scene and short animation in the connected Blender desktop application. Supply a title and 1–12 primitive objects, each with a name, shape (cube, sphere, cylinder, cone or torus), optional hex color, start and end positions, and optional scale. Golem creates an editable .blend project, a PNG preview, attempts an MP4 animation and a GLB export for use as game-ready scene assets. Returns the project folder, asset list and explicit checks. Never write or run arbitrary Python code; this action uses Golem\'s fixed Blender script.',
    input: s.obj({
      title: s.str({ min: 1, max: 80 }),
      seconds: s.num({ min: 1, max: 20, int: true, optional: true }),
      fps: s.num({ min: 24, max: 60, int: true, optional: true }),
      width: s.num({ min: 640, max: 1920, int: true, optional: true }),
      height: s.num({ min: 360, max: 1080, int: true, optional: true }),
      objects: s.arr(s.obj({
        name: s.str({ min: 1, max: 48 }),
        shape: s.str({ enum: ['cube', 'sphere', 'cylinder', 'cone', 'torus'] }),
        color: s.str({ max: 7, optional: true }),
        start: vector,
        end: vector,
        scale
      }), { min: 1, max: 12 })
    }),
    summary: i => i.title,
    run: (i, ctx) => blender.createAnimation(i, ctx.signal)
  });
}
module.exports = { install };
