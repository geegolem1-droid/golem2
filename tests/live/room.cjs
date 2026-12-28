'use strict';
// Fetches real Python packages from where Golem gets them, checks their fingerprints, and uses them in the sealed room.
// Needs the open internet and a window system: npx electron tests/live/room.cjs [numpy openpyxl …]
const { app, BrowserWindow, session, protocol } = require('electron'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'); protocol.registerSchemesAsPrivileged(require('../../src/main/protocol.cjs').PRIVILEGES);
const { makeRoom } = require('../../src/main/room/room.cjs'), { Wheels, imports } = require('../../src/main/room/wheels.cjs');
const JOBS = {
  openpyxl: 'import openpyxl\nb = openpyxl.Workbook(); b.active["A1"] = "Clamps"; b.save("a.xlsx"); print(openpyxl.load_workbook("a.xlsx").active["A1"].value)', docx: 'import docx\nd = docx.Document(); d.add_paragraph("Clamps"); d.save("a.docx"); print(docx.Document("a.docx").paragraphs[0].text)', pptx: 'import pptx\np = pptx.Presentation(); p.slides.add_slide(p.slide_layouts[0]).shapes.title.text = "Clamps"; p.save("a.pptx"); print(pptx.Presentation("a.pptx").slides[0].shapes.title.text)',
  pypdf: 'from reportlab.pdfgen import canvas\nimport pypdf\nc = canvas.Canvas("a.pdf"); c.drawString(50, 50, "Clamps"); c.save(); print(pypdf.PdfReader("a.pdf").pages[0].extract_text())', numpy: 'import numpy as np\nprint("Clamps", np.arange(6).reshape(2, 3).sum())', pandas: 'import pandas as pd\nprint(pd.DataFrame({"drill": ["Clamps"]}).to_csv())', PIL: 'from PIL import Image\nImage.new("RGB", (40, 20), "gold").save("a.png"); print("Clamps", Image.open("a.png").size)', matplotlib: 'import matplotlib\nmatplotlib.use("Agg")\nimport matplotlib.pyplot as plt\nplt.plot([1, 2]); plt.savefig("a.png"); print("Clamps")'
};
const LOG = process.env.ROOM_LOG, say = (...a) => { console.log(...a); if (LOG) fs.appendFileSync(LOG, a.join(' ') + '\n'); }; // on Windows a program with a window cannot always write to the console
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const want = process.argv.slice(2).filter(x => JOBS[x]), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'golem-room-')), wheels = new Wheels({ dir, fetch: (...a) => fetch(...a) }), room = makeRoom({ BrowserWindow, session }); let bad = 0;
  for (const name of want.length ? want : Object.keys(JOBS)) { const t = Date.now(), code = JOBS[name]; try { const { names, unknown } = wheels.find(imports(code)); if (unknown.length) throw new Error('unknown: ' + unknown); const files = await wheels.get(names), r = await room({ kind: 'python', main: '/tmp/code.py', args: [], stdin: '', files: [{ path: '/tmp/code.py', data: Buffer.from(code) }], packages: names, wheels: files, lock: wheels.lock() }); if (r.code || !/Clamps/.test(r.out)) throw new Error(r.err.slice(-600) || r.out || 'nothing came out'); say('ok   ', name, '-', names.join(', '), `(${Date.now() - t} ms)`); } catch (e) { bad++; say('FAILED', name, '-', e.message); } }
  fs.rmSync(dir, { recursive: true, force: true }); app.exit(bad ? 1 : 0);
});
