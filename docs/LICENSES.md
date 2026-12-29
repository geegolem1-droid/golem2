# Third-party software

Golem ships these packages. All allow this use. Checked on 2026-12-22 from `package-lock.json`.

| Licence | Packages |
| --- | --- |
| MIT, inside `src/main/blender/golem3d.txt` with its licence text | three.js 0.188.0 |
| MIT (Electron and Chromium add their own notices next to `Golem.exe`) | Electron, cannon-es, fflate, qrcode-generator, selfsigned, htmlparser2, @noble/hashes, @peculiar/*, @napi-rs/canvas, dom-serializer, html-escaper, pvtsutils, pvutils, tsyringe, zod, jose, eventsource, eventsource-parser, pkce-challenge, cross-spawn, path-key, shebang-command, shebang-regex |
| MIT, from GitHub and Microsoft | @microsoft/copilot-sdk, vscode-jsonrpc, and lossless-json |
| Apache-2.0 | pdfjs-dist, @mozilla/readability, cssomnom, reflect-metadata, @modelcontextprotocol/client, @modelcontextprotocol/core, @opentelemetry/api |
| BSD-2-Clause, BSD-3-Clause | css-select, css-what, domelementtype, domhandler, domutils, entities, nth-check, asn1js, bytestreamjs, pkijs |
| ISC, 0BSD | earcut, linkedom, boolbase, uhyphen, tslib, isexe, which |
| MPL-2.0 (used unchanged; source at [kewisch/ical.js](https://github.com/kewisch/ical.js)) | ical.js |
| MPL-2.0 (used unchanged; source at [pyodide/pyodide](https://github.com/pyodide/pyodide)) | Pyodide 314.0.8. It holds CPython 3.14 and its standard library (PSF-2.0) and small parts under MIT, BSD, zlib and Apache-2.0 |
| SIL Open Font License 1.1 | Inter, Source Serif 4, JetBrains Mono, Cinzel, Cormorant Garamond, Jost, Jersey 10, 15, 20 and 25 (texts in `src/renderer/assets/fonts/LICENSES.txt`). Outlines of five of them are in `src/main/maya/letters.json`, for letters made of solid shapes |

Athena, which ships inside Golem, has its own packages: @google/genai and jsQR (Apache-2.0; the text of jsQR is in `anansi/ui/jsqr-license.txt`), koffi, @modelcontextprotocol/sdk and what they use (MIT, ISC, BSD, Apache-2.0), and Electron. Checked on 2026-12-26 from `anansi/package-lock.json`.

GitHub's Copilot program (`@microsoft/copilot-sdk-win32-x64`, MIT) is not in the installer. Golem downloads it from npm when the owner connects Copilot. Using it falls under GitHub's own terms. Checked on 2026-12-27.

The eight menu sounds in `src/renderer/assets/sounds` were made for Golem by code, from noise and sine waves. Nothing in them comes from anybody else. Each file carries a signed note that Claude made it.

Python packages for skills, such as openpyxl (MIT) or numpy (BSD), are not in the installer. Golem downloads one from Pyodide's list or PyPI when a script that the owner allowed needs it. Checked on 2026-12-28.

Build tools (electron-builder, playwright-core and what they use) are MIT, ISC, BSD, Apache-2.0, BlueOak, Python-2.0 or WTFPL, and are not shipped.
