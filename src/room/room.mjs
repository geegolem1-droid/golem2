// The page of the sealed room, see src/main/room/room.cjs. It fetches the job, lets a worker do it, and hands the result back.
// A job and a result are one piece of data: the length of a list, the list as JSON, then the files one after another.
const open = buf => { const n = new DataView(buf).getUint32(0), job = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); let at = 4 + n; job.files = job.files.map(([path, size]) => { const data = new Uint8Array(buf.slice(at, at + size)); at += size; return { path, data }; }); return job; };
const close = r => { const files = r.files || [], head = new TextEncoder().encode(JSON.stringify({ ...r, files: files.map(f => [f.path, f.data.length]) })), n = new Uint8Array(4); new DataView(n.buffer).setUint32(0, head.length); return new Blob([n, head, ...files.map(f => f.data)]); };
const done = r => fetch('done', { method: 'POST', body: close(r) });
try {
  const job = open(await (await fetch('job')).arrayBuffer()), w = new Worker(job.kind === 'python' ? 'python.mjs' : 'script.mjs', { type: 'module' });
  w.onmessage = e => done(e.data); w.onerror = e => done({ out: '', err: e.message || 'It could not be started.', code: 1 }); w.postMessage(job);
} catch (e) { done({ out: '', err: String(e?.message || e), code: 1 }); }
