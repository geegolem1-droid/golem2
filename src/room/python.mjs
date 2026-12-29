// Runs one Python script inside the sealed room, with Pyodide: Python made for a browser. It has a disk of its own in memory and nothing else.
import { loadPyodide } from './pyodide/pyodide.mjs';
const MOST = 200000;
onmessage = async ({ data: job }) => {
  const said = { out: '', err: '' }, dec = { out: new TextDecoder(), err: new TextDecoder() }, hear = k => ({ write: b => { if (said[k].length < MOST) said[k] += dec[k].decode(b, { stream: true }); return b.length; }, isatty: false });
  const finish = more => postMessage({ out: said.out, err: said.err, ...more });
  try {
    const input = new TextEncoder().encode(job.stdin || ''); let read = 0;
    const py = await loadPyodide({ indexURL: './pyodide/', packageBaseUrl: new URL('./wheels/', import.meta.url).href, lockFileURL: './wheels/lock.json', args: ['-B'], env: { HOME: '/home/claude', PYTHONDONTWRITEBYTECODE: '1' }, stdout: () => {}, stderr: () => {} });
    if (job.packages.length) await py.loadPackage(job.packages, { messageCallback: () => {}, errorCallback: () => {} });
    py.setStdout(hear('out')); py.setStderr(hear('err')); py.setStdin({ read: b => { const part = input.subarray(read, read + b.length); b.set(part); read += part.length; return part.length; }, isatty: false });
    const { FS } = py, times = new Map(), folder = p => { let at = ''; for (const x of p.split('/').slice(1, -1)) { at += '/' + x; try { FS.mkdir(at); } catch { /* it is there */ } } };
    for (const d of job.folders) folder(d + '/x'); for (const f of job.files) { folder(f.path); FS.writeFile(f.path, f.data); times.set(f.path, f.data); }
    py.globals.set('_job', py.toPy({ main: job.main, args: job.args, cwd: job.cwd }));
    const code = py.runPython(`
import sys, os, runpy, traceback
def _go(j):
    os.chdir(j['cwd']); sys.argv = [j['main'], *j['args']]; sys.path[:0] = [os.path.dirname(j['main']), j['cwd']]
    code = 0
    try: runpy.run_path(j['main'], run_name='__main__')
    except SystemExit as e:
        code = e.code if isinstance(e.code, int) else 0 if e.code is None else 1
        if code and not isinstance(e.code, int): print(e.code, file=sys.stderr)
    except BaseException as e:
        t = e.__traceback__
        while t and ('runpy' in t.tb_frame.f_code.co_filename or t.tb_frame.f_code.co_name == '_go'): t = t.tb_next
        traceback.print_exception(type(e), e, t); code = 1
    for s in (sys.stdout, sys.stderr):
        try: s.flush()
        except Exception: pass
    return code
_go(_job)`);
    // What is new or different afterwards is what the script made.
    const files = [], same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]), walk = d => { for (const n of FS.readdir(d)) { if (n === '.' || n === '..' || n === '__pycache__') continue; const p = d + '/' + n, s = FS.lstat(p); if (FS.isDir(s.mode)) walk(p); else if (FS.isFile(s.mode) && s.size && s.size <= job.most && files.length < job.many) { const b = FS.readFile(p), was = times.get(p); if (!was || !same(was, b)) files.push({ path: p, data: b }); } } };
    for (const d of job.folders) if (!job.folders.some(o => o !== d && d.startsWith(o + '/'))) walk(d); finish({ code, files });
  } catch (e) { said.err += (said.err ? '\n' : '') + String(e?.message || e); finish({ code: 1 }); }
};
