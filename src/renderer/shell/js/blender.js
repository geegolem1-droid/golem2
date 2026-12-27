import { h, call, run, toast, row, page, badge } from './lib.js';
import { addSection } from './settings.js';

function blenderView(root) {
  const panel = h('div');
  const draw = status => {
    const content = [
      row('Blender status', status.ready ? status.version || 'Connected' : 'Not connected', badge(status.ready ? 'Ready' : 'Needs setup', status.ready ? 'ok' : 'warn')),
      row('Application', status.executable || 'No Blender executable selected'),
      h('p.muted.small', status.note || ''),
      h('div.row',
        h('button.btn.primary', { onclick: run(async () => { try { draw(await call('blender:choose')); toast('Blender connection checked.'); } catch (e) { toast(e.message, { bad: true }); } }) }, 'Choose Blender'),
        h('button.btn', { onclick: run(async () => { try { draw(await call('blender:get')); } catch (e) { toast(e.message, { bad: true }); } }) }, 'Check again')
      ),
      h('p.muted.small', 'Once connected, ask the Animation Agent to create a scene or animation. Golem saves the editable .blend file, a preview image, and attempts MP4 and GLB exports in its local Blender Projects folder.'),
      h('p.muted.small', 'Blender is a separate free application. Golem does not bundle it or run arbitrary scripts.')
    ];
    panel.replaceChildren(...content);
  };
  root.append(page('Blender', 'Connect Blender to Golem’s Development team.', panel));
  call('blender:get').then(draw).catch(e => toast(e.message, { bad: true }));
}
export function installBlender() {
  addSection('blender', 'Blender', 'box', blenderView);
}
