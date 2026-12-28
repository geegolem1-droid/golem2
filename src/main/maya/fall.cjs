'use strict';
// Things that fall and bump into each other. It is worked out here, before Maya starts, and written down as plain movement: the same every time.
const C = require('cannon-es');
// rows: [{ id, physics, kind, half: [x, y, z], mid: [x, y, z], at(frame) → { p, q } }], in meters and with quaternions as [w, x, y, z].
function fall(rows, { frames, fps, floor }) {
  const world = new C.World({ gravity: new C.Vec3(0, 0, -9.81), allowSleep: true }), stuff = new Map(), of = (bounce, grip) => { const k = bounce + '|' + grip; if (!stuff.has(k)) { const m = new C.Material(k); m.restitution = bounce; m.friction = grip; stuff.set(k, m); } return stuff.get(k); }; world.solver.iterations = 25; world.broadphase = new C.SAPBroadphase(world); if (floor) world.addBody(new C.Body({ type: C.Body.STATIC, shape: new C.Plane(), material: of(0.5, 0.6) }));
  const list = rows.map(r => {
    const f = r.physics, falls = f.kind === 'falls', now = r.at(1), round = r.kind === 'ball' && Math.max(...r.half) - Math.min(...r.half) < 1e-6, shape = round ? new C.Sphere(r.half[0]) : new C.Box(new C.Vec3(...r.half.map(v => Math.max(v, 0.002)))), body = new C.Body({ mass: falls ? f.mass : 0, type: falls ? C.Body.DYNAMIC : C.Body.KINEMATIC, material: of(f.bounce, f.grip), linearDamping: 0.03, angularDamping: 0.08, sleepSpeedLimit: 0.05, sleepTimeLimit: 0.6 }); body.addShape(shape, new C.Vec3(...r.mid));
    const put = ({ p, q }) => { body.position.set(...p); body.quaternion.set(q[1], q[2], q[3], q[0]); }; put(now); if (falls && f.at > 1) { body.type = C.Body.KINEMATIC; body.updateMassProperties(); } else if (falls) body.velocity.set(...f.push); world.addBody(body); return { r, f, falls, body, put, held: falls && f.at > 1, moves: !falls && r.moves, loc: [], rot: [] };
  });
  const STEPS = 10, dt = 1 / fps / STEPS;
  for (let frame = 1; frame <= frames; frame++) {
    for (const x of list) { if (x.held && frame >= x.f.at) { x.held = false; x.body.type = C.Body.DYNAMIC; x.body.updateMassProperties(); x.body.velocity.set(...x.f.push); x.body.wakeUp(); } if (x.falls) { const { position: p, quaternion: q } = x.body; let r = [q.w, q.x, q.y, q.z]; const last = x.rot.at(-1); if (last && last[1] * r[0] + last[2] * r[1] + last[3] * r[2] + last[4] * r[3] < 0) r = r.map(v => -v); x.loc.push([frame, p.x, p.y, p.z]); x.rot.push([frame, ...r]); } }
    if (frame === frames) break; for (const x of list) if (x.moves) { const a = x.r.at(frame), b = x.r.at(frame + 1); x.put(a); x.body.velocity.set(...b.p.map((v, i) => (v - a.p[i]) * fps)); }
    for (let k = 0; k < STEPS; k++) world.step(dt);
  }
  return new Map(list.filter(x => x.falls).map(x => [x.r.id, { loc: x.loc, rot: x.rot }]));
}
module.exports = { fall };
