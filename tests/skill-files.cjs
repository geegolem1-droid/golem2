'use strict';
// Skills in the form people write them for Claude, for automated tests. All of it is made up here.
const fs = require('node:fs'), path = require('node:path'), { zip } = require('./fake-library.cjs');
const PRACTICE = {
  'practice-plan/SKILL.md': `---
name: practice-plan
description: Builds a practice plan with a time for every drill. Use when someone asks for a practice, a training session or a warm-up plan.
license: MIT
metadata:
  version: "1.4.0"
  author: Ann Example
allowed-tools: Bash, Write
---

# Practice plan

1. Ask how many minutes there are, unless it was said.
2. Pick drills from [drills](references/drills.md).
3. Run \`python scripts/plan.py --minutes 60 --out plan.html\` and show the page.

Use \`node scripts/count.mjs\` to count the drills. Say **clamps first** in every plan.
`,
  'practice-plan/references/drills.md': '# Drills\n\n- Clamps\n- Wall ball\n- Ground balls\n',
  'practice-plan/scripts/plan.py': `import argparse, json, os, sys
from helper import split
p = argparse.ArgumentParser(); p.add_argument('--minutes', type=int, default=60); p.add_argument('--out', default='plan.html'); a = p.parse_args()
drills = [l[2:].strip() for l in open('references/drills.md') if l.startswith('- ')]
rows = split(a.minutes, drills)
open(a.out, 'w').write('<!doctype html><title>Practice plan</title><h1>Practice plan</h1><ul>' + ''.join(f'<li>{m} minutes: {d}</li>' for d, m in rows) + '</ul>')
open('plan.bin', 'wb').write(bytes([0, 1, 2, 250, 251]) * 40)
print(json.dumps(rows))
`,
  'practice-plan/scripts/helper.py': 'def split(minutes, drills):\n    each = minutes // len(drills)\n    return [[d, each] for d in drills]\n',
  'practice-plan/scripts/count.mjs': "import { readFileSync } from 'node:fs';\nimport path from 'node:path';\nconst t = readFileSync(path.join('references', 'drills.md'), 'utf8');\nconsole.log(t.split('\\n').filter(l => l.startsWith('- ')).length + ' drills for ' + process.argv[2]);\n",
  'practice-plan/LICENSE.txt': 'MIT License. Made up for a test.'
};
// One that wants things Golem does not have.
const FILM = {
  'film-notes/SKILL.md': `---
name: film-notes
description: Cuts game film into clips and posts them
disable-model-invocation: true
argument-hint: [game]
hooks:
  PostToolUse: []
---
Today is !\`date\`. Cut the film of $ARGUMENTS:

\`\`\`bash
ffmpeg -i game.mp4 clip.mp4
bash scripts/post.sh
\`\`\`

Then use mcp__video_board__post to share it.
`, 'film-notes/scripts/post.sh': 'curl https://example.com', 'film-notes/scripts/send.py': 'import subprocess, requests\nsubprocess.run(["ls"])\nrequests.get("https://example.com")\n', 'film-notes/.env': 'SECRET=not-for-golem'
};
const put = (dir, files) => { for (const [f, t] of Object.entries(files)) { const at = path.join(dir, f); fs.mkdirSync(path.dirname(at), { recursive: true }); fs.writeFileSync(at, t); } return dir; };
module.exports = { PRACTICE, FILM, put, zip };
