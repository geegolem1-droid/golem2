# Architecture

## The whole picture

```mermaid
flowchart LR
  subgraph PC[Windows PC]
    subgraph R[Window: sandboxed, no Node, no internet]
      SH[Shell: chat and pages] --- LG[Frame: Golem 2 tabs]
    end
    subgraph M[Main process: holds the data and all rights]
      IPC[IPC gate: known channel, right sender, valid input]
      ACT[Action list] --> PERM[Permissions and approvals] --> LOG[Activity log]
      CHAT[Chat] --> ACT
      AUTO[Automations] --> ACT
      CHECKS[Background checks]
      STORE[(Encrypted store)] --- VAULT[(Vault, locked by Windows)]
      CON[Connectors: AI, search, web, Google, Canvas, Scorecard]
      PH[Phone gate]
    end
    H[GolemControl.exe: fixed list of commands]
    SH <-->|typed calls| IPC --> CHAT & STORE
    ACT --> CON & H & STORE
  end
  CON <-->|HTTPS| NET[Services the owner connected]
  PH <-->|sealed messages| REL[Relay in the owner's own Cloudflare] <--> MOB[Phone app]
```

## Where things are

| Folder | Holds |
| --- | --- |
| `src/main/core` | Store, vault, permissions, actions, audit log, backups, move from 2.2, IPC gate |
| `src/main/offline` | Offline mode. `offline.cjs` finds and starts Ollama, fetches and removes models, and holds the switch (`store.ai.privateMode`). `models.cjs` lists what Golem offers. `kit.cjs` makes requests short enough for a small model: a few fitting tools in short words, `more_tools` for others, the dates by name, and small slips put right. `line.cjs` talks only to this PC and lets one request through at a time, the owner's first. Which AI is asked is still decided in one place, `ai/service.cjs` |
| `src/main/ai` | Providers, chat loop, fixed instructions. `boost.cjs` picks the model for projects and creations and moves on at a limit |
| `src/main/creations` | What Golem makes, with versions. `tryout.cjs` tests a page in a hidden window with its own empty session, `checks.cjs` holds what is checked, `fixes.cjs` takes a fixed version back and keeps the notes |
| `src/main/made` | What the agents made, of every kind, as one list of pointers without copies. An action says what it made with `made: [type, ref, { title, kind }]` next to its result; `install.cjs` has one source per type (`core.made.source`) that says what the thing is called now, whether it is still there and where it opens. A new kind of thing needs one source and one `made`. The links in every chat and the page Agents, Creations both come from here (`made.js` in the shell). Nothing from a private chat is written down |
| `src/main/school/notes.cjs` | Notes for the school day. A note is an item of Knowledge (type `classnote`); its body holds what was typed and its pictures, each a file of its own with its SHA-256 and the text read out of it. Ids never change and `rev` counts the changes, so the notes can go to another place later. `notes-install.cjs` has the channels, the screenshot and the tool look_at_class_notes. The page is `js/notes.js`, the camera and cropping `js/notes-pictures.js` |
| `src/main/core/left-behind.cjs` | Erases what a removed part left on this PC, once the window of the new version has opened. It can be cut off at any point, and a restored backup does not bring those stores back |
| `src/main/groupchat` | The Group Chat: every message between agents, written down by code hooks in the team, chats, approvals, Hermes, update requests and AgentMail. A chat is stored as parts of 200 messages (`gc-<chat>-<n>`). `threads.cjs` writes down what an agent thinks and does for one message, one file for each thread (`gt-<message>`) and a short list for each chat (`gi-<chat>`) |
| `src/main/table` | The Round Table. `table.cjs`: a job is a team project with `table: true`, whose tasks run up to three at once, each with what it needs from earlier ones and nothing else. It counts AI requests (`meter`), waits when a provider says too fast, and records which areas a result comes from (`areas`). `desks.cjs`: one hidden browser for each agent, with an own empty session in memory. `screens.cjs`: who is active right now, from the events of the chats (`chat`) and the voice calls in Golem (`call`), and what each one has open, from the desks, the Canvas desks and the web actions (`actions.watch`); it opens the browser of an agent in a chat only while the owner looks closer at it (`eyes`, `open`), and `read_page` then reads through that browser (`through`); it keeps the last page of each in memory, decides what an agent may see of another one (`peek`), says how many may be open (`room`), and makes pictures only while the page is watched (`eyes`). Whoever opens a page for a chat calls `screens.use(desk, chatId)` first. `desks.put({ who, kept: true, private: true })` gives an agent a browser that keeps its session on this PC and whose page nobody else at the table sees; that is meant for signed-in work. `install.cjs`: the four actions, the channels, and the pictures for the page `table.js` |
| `src/main/lockers` | What the owner allows each agent. `Permissions.decide` asks here before every step |
| `src/main/texts` | Texting with High John. `john-worker.js` runs in the owner's own Cloudflare account and answers while the PC is off, `texts.cjs` sets it up, sends it the copy of the plans and fetches the conversation. A question that needs Golem waits in the helper (`asks`); a sleeping WebSocket (`/pc/bell`) tells the PC to fetch it, `texts.answer` runs it as a chat with `texted`, and the next visit brings the answer. With "Let my texts do things" on, the helper's AI is not asked while Golem is near: the text itself goes to the PC as an order (`orders`), `doing.cjs` runs it as a kept chat (`texted.do`) and is told of every step through `ctx.far` in `core/actions.cjs`, which can only make a verdict stricter; its questions, codes and limits live there too. `far-tools.cjs` has the tools that only such a chat gets (`use: ['text']`): see and steer work, message an agent, run a check. When Golem does not come within 25 seconds, the helper answers from its copy and says so. A question with `mail` becomes an email: `texts.email` lets the chat write it and `core.mailOwner` gives it to Eshu. `remind-worker.js` is put into the same helper: it keeps the reminders (`rem`), works out their moment on the owner's clock and texts them from the helper's one alarm. `live-worker.js` is put there too: `Call` is a live line to Gemini that does not know where sound and pictures come from, `Door` is the way in, today the private page in `live/`. Another way in only has to make a `Call` and give it an `out`. `live/track.js` keeps each mark on its thing, on the device of the caller. The helper reports its version and what memory it holds, and `memoryBrief` tells the agent there how his memory stands, like `Streams.aboutMe` does in Golem |
| `src/main/knowledge/streams.cjs` | High John's memory: one word search over everything Golem keeps, read again part by part when it changes. `few()` for each question, `look()` for the tool look_back, `copy()` for the helper online. `john.cjs` connects it |
| `src/main/school/algebra.cjs` | Exact algebra with fractions of whole numbers, for the tool `check_math`. No imports, because `texts.cjs` also puts it into the helper online |
| `src/main/voice/calls.cjs` | The list of calls. Video calls come from the helper with an id of their own, voice calls are a talk in an agent's chat |
| `src/main/core/frozen.cjs` | Ctrl+Shift+L. The list of channels that only read; while Golem is frozen every other call from the window is refused, whatever was pressed. `freeze.js` in the shell holds back clicks and keys before a page sees them. A new page that only shows something needs its reading channel on the list, and a menu button that only moves around needs `data-go` |
| `src/main/home` | Home. `pulse.cjs` listens to chats, projects, checks and the log and says what each agent does right now; nothing of it is saved. `talk.cjs` is the quick call with High John: a live line from this PC straight to Gemini, with the window only bringing and playing sound. `hands.cjs` lets him work Golem's own window on a call: it holds the tools, what needs a spoken yes, and the user guide he looks things up in (`user-guide.txt`, a copy of `docs/USER_GUIDE.md`; a test compares them). `john-hands.js` in the shell does the moving, `john-find.js` finds a thing by its name. `galaxy.js` in the shell is the picture (places, the tilt of each circle, point of view, what lies in front, pixels, where names go), `galaxy-worker.js` lays its layers on each other beside the window, `galaxy-view.js` turns drags, the wheel and keys into a point of view, `galaxy-home.js` puts the names on it, `pixel-words.js` draws them |
| `src/main/home/song.cjs` | The owner's songs: the list, which one comes at each unlock (`unlocked()`), and adding many. Each is checked by its first bytes and kept by `files.cjs`, marked `apart`, so exports leave it out. None is ever in the repository or the installer. `song.js` in the shell plays them and draws the control at the top and the page in Systems: `armSong()` when the PIN was right, `startSong()` in the moment the asteroids set off. Each reason to be quiet has a name in `WHY`; add one with `hold(name, on)` |
| `src/renderer/shell/js/sounds.js` | The menu sounds. It listens for the whole window, so a new button needs nothing: what a click means is read from the button (`aria-expanded`, `summary`, a switch) by `sound-rules.js`. One sound at a time, the stronger one wins. `effects.sound(name)` in `lib.js` plays one from anywhere; `toast(text, { sound: '' })` is a silent note, `data-mute` a silent corner. The files in `src/renderer/assets/sounds` were made by code for Golem |
| `src/renderer/shell/js/menu-use.js`, `menu-use-page.js`, `src/main/usage/menu-use.cjs` | Menu use. Every entry made with `link()` in `app.js` is noted while it is drawn, so a new tab or entry is counted and listed by itself. Entries for things with names of their own (chats, rooms) share one line: give `link()` a `key` and `many`. A page with tabs of its own puts them into `inner`. `nav.go(to, { own: false })` opens a page that the owner did not choose |
| `src/main/crew` | Chronos, Eshu and Gid Bot. `rule.cjs` is the fixed approval rule, `results.cjs` reads the real test results, `gidbot.cjs` watches and asks, `post.cjs` sends every email to the owner from Eshu's inbox and reads the three inboxes, `news.cjs` decides what is emailed without being asked for, `memory.cjs` the shared memory, `briefing.cjs` the text for Athena. `install.cjs` ends a project in a fixed order |
| `src/main/anansi`, `anansi/` | Athena, an Electron app of its own with its source in `anansi/`. `npm run anansi` packs it into `anansi/release/pack` and writes `src/main/anansi/pack.json`, the SHA-256 of every file, which ends up inside the sealed asar. `place.cjs` puts it in place and takes it back, `link.cjs` is the way to it (a named pipe with a key, other side `anansi/src/link.js`), `windows.cjs` what only Windows can do, `../anansi.cjs` joins them. Its Electron must be the version in `anansi/package-lock.json`; raising that makes every PC download a new runtime The assistant is called Athena. Until 3.0.0 it was Anansi, and folders, program file, pipe and channels keep that name inside, because its data folder holds the Windows key for its saved API keys, and because a folder called Athena can belong to an Athena from long before. |
| `src/main/habits` | Working and coding skills that ship with the app. How they are kept up to date: [HABITS.md](HABITS.md) |
| `src/main/tab-groups.cjs`, `src/main/tab-sort.cjs` | Tab groups. `tab-groups.cjs` holds them for `browser.cjs`: each tab has a `group`, `order()` gives the tabs as they are shown (a group stands where its first tab is), and with the switch on, a group for each account takes the place of the others without changing them. `browser:group` is the one channel for changes by hand. `tab-sort.cjs`: `wants()` tells from the owner's words whether a question in the Ask panel is about the tabs, `tabJob()` then answers it in place of a normal answer (`job` in `chats.send`) with one request of its own, whose answer is a line like "4: School" for each tab. `tab-groups.js` in the shell draws the names, the menus and the dragging |
| `src/main/browser.cjs` | The browser: one view per tab, drawn on top of the window where `browser-page.js` says there is room. One storage partition per account. `leave()` ends the session when another page of Golem opens: the views close, the tabs stay as rows without a view, and `wake()` opens one again with its history when it is picked. `keep()` saves address, name, account, order and the tab in front in `browser-tabs`. The views have no preload, no permissions, and only http and https. `read()` takes the text of the open tab for a question in the side chat, in a world of its own that the page cannot see |
| `src/main/computer`, `helper/` | Computer sessions; the C# helper |
| `src/main/messages`, `helper/phone/` | Messages from the iPhone. `GolemPhone.exe` speaks to it over Bluetooth: the Message Access Profile gives the texts and takes an answer, Apple's notification service gives the names of groups. It has no internet, writes no file and knows a fixed list of commands. `messages.cjs` keeps the line, stores the texts (`imessage`, not in backups), puts the two halves together and sends. No action, stream, search or notice of Golem reads it, and a test holds that |
| `src/main/voice` | Speech to text (Windows or the AI provider). `mic.cjs` reads Windows' microphone switches when it did not open; `js/mic.js` in the window opens it and gives the reason |
| `src/main/knowledge`, `research` | Library, search, web reading, research |
| `src/main/viewer` | The viewer for files. `kinds.cjs` says what a file is, `shelf.cjs` keeps open files in memory and answers `golem://app/_open/<token>` in parts, `drive.cjs` reads a link to Google Drive and brings the file, a long video piece by piece. PDFs are drawn by `src/renderer/viewer` at `golem://viewer`, cut off from the rest. The window side is `shell/js/viewer.js`: `openFiles(list)` and `openDrive(url)`. `office.cjs` turns docx, xlsx, pptx and csv into a plain page, in a worker of its own |
| `src/main/integrations` | Google, mail, AgentMail, calendar, Canvas. `calendar.cjs` keeps the short list of the next 60 days for the planner, chats and checks. `calendar-page.cjs` is the Calendar page: any week with everything in an event, sealed on this PC for when there is no internet, and the owner's own changes. `event-text.cjs` turns what others wrote in an event into words and links. `mail.cjs` reads and sends, `mail-desk.cjs` is the Email page: lists straight from the mailbox, every change with its undo, labels, snooze, rules and away reply. `letter.cjs` cleans a designed email and serves it at `golem://app/_letter/<token>`, `mail-write.cjs` builds what goes out |
| `src/main/drive` | The Drive tab. `files.cjs` lists and changes files and remembers the last lists, `doc.cjs` turns a Google Doc into lines with their places and typed changes into Google's requests, `sheet.cjs` and `deck.cjs` do the same for Sheets and Slides. The window side: `shell/js/drive-kit.js` holds everything the tab can do, the other `drive*.js` files only draw, and `drive.css` holds the look with its colors and sizes at the top |
| `src/main/plugins` | Plugins. `package.cjs` reads and writes Claude's format, `packs.cjs` keeps the installed ones, `plugins.cjs` is the MCP client: sign-in and turning a service's tools into Golem actions |
| `src/main/automation`, `proactive` | Workflows; background checks |
| `src/main/recruiting` | Schools, Scorecard, research per school, coach drafts |
| `src/main/invest` | Investments. `sources.cjs` is the only file that goes out: the SEC, GDELT and Alpha Vantage, each with its own pace and errors in plain words. `numbers.cjs` turns the SEC's facts into lines with an id (F1), a source and a link; `news.cjs` picks the top stories without AI; `check.cjs` drops every line of the AI with a number, a direction or a promise that its material does not hold; `ideas.cjs` sifts all companies with fixed rules. `invest.cjs` keeps the list and does the research, `install.cjs` has the page's channels and the bot's tools. `chats.closed()` and `chats.stays()` keep the bot's chats out of memory, search, Supermemory, the phone, texts and calls. There is no way to trade in here, and there must never be one |
| `src/main/phone`, `src/phone` | Pairing, sealed messages, links; the phone app |
| `src/main/crew/orders.cjs` | Code from ChatGPT: CodeBot's prompt, the pasted answer, its test, Gid Bot's question. `team.waits` pauses the project between tasks until the code is there |
| `src/main/research/topics.cjs` | Research notes: library notes with the source `research`, by topic |
| `src/main/school/beside.cjs`, `browser.cjs` `work()` | Grade this: guesses the assignment of a page and hands the owner's own text on it to GradeBot |
| `src/main/school/progress.cjs` | How far each assignment is, its targets and its linked Google Doc. `look(id)` gives one of four stages, and the turned-in check words its message from that. AI only through GradeBot, and by itself only with the switch of that assignment |
| `src/main/school/canvas-*.cjs` | The Apollo agents in the owner's Canvas. `canvas-pages.cjs` reads the pages, inside the page: the data Canvas writes into them (`ENV`) and their tables. `canvas-desk.cjs` is a desk like those of the Round Table that shares the sign-in of one account of the Browser and may only open and read. One session has one watcher, so it tells the agents' windows from the owner's tabs. `canvas-web.cjs` runs the rounds and gives the result in the shape of Canvas's API, so `integrations/canvas.cjs` treats the pages, the token and the link alike. `ways()` there says which of them counts: once the pages were read, only they do, unless the owner set `by: 'link'`. Whoever needs a due date calls `canvas.fresh()` and then reads the one list; nothing opens Canvas for itself. `canvas-install.cjs`: channels, `look_in_canvas` and the word when Canvas signs out |
| `src/main/school/rubrics.cjs`, `grader.cjs`, `work.cjs` | RubricChaser keeps rubrics from what the Canvas reader gets anyway. GradeBot's check is one request with one JSON answer, cleaned by code: every line exactly once, only quotes that are in the work, no grades. `send` takes any AI |
| `src/main/school`, `agents`, `usage` | School, grades and planner; the agent team and its projects; how much of each service is used |
| `src/main/usage` | `usage.cjs` counts what Golem sends and asks the services. `counts.cjs` reads the count files of Athena and Crew, `total.cjs` makes the one total and names what is missing. `crew.cjs` puts `crew-count.js` into Crew's own program folder and takes it out again; that file runs inside Crew, not in Golem. The helper for texts and calls keeps its own `tally`, which `texts.online()` hands over |
| `src/main/know` | How High John and Chronos know Golem. `read.cjs` reads the menus, settings, documents and the top of every file from the code itself, `atlas.cjs` makes the map from it and adds agents, tools, checks and jobs from the running Golem, `live.cjs` says how it is right now, `find.cjs` finds the parts a question needs by counting words, without AI. `texts.cjs` puts `find.cjs` into the helper online and sends it a copy of the map |
| `src/main/copilot` | GitHub Copilot, through the Copilot SDK. `pack.cjs` gets GitHub's program from npm and checks it, `copilot.cjs` signs in, asks whether the plan is on, and turns the SDK into the same shape as every other AI (`chat()`), `ram.cjs` is the disk in memory that the program writes to |
| `src/main/blender` | The Studio. `scene.cjs` reads and checks a scene and works out every number, `people.cjs` and `props.cjs` what people and things look like, `stage.py` builds it inside Blender, `run.cjs` starts Blender, `studio.cjs` keeps the list of films and photos, `kit.cjs` puts the 3D kit into games. The kit itself is built with `tools/golem3d` |
| `src/main/maya` | Autodesk Maya as the second program for videos. `which.cjs` decides which program makes a video, `find.cjs` finds Maya, `set.cjs` with `forms.cjs`, `paint.cjs` and `fall.cjs` works out every shape, picture, light and movement of a plan, `stage.py` builds and draws it inside Maya, `cutter.cjs` and `mp4.cjs` put the film together, `maya.cjs` holds it all for the Studio. `letters.json` is made with `tools/maya/letters.py` |
| `src/renderer/shell` | The window. `app.js` holds the four sections, `sky.js` the starry sky behind them |

A new part plugs in with one line in `src/main/features.cjs` and one in `src/renderer/shell/js/features.js`.

## How an action runs

```mermaid
sequenceDiagram
  participant A as AI or automation
  participant X as Action list
  participant P as Permissions
  participant O as Owner
  A->>X: name and input
  X->>X: check the input against the action's schema
  X->>P: level, area, was outside text read?
  alt allowed
    P-->>X: go
  else needs a yes
    P->>O: exact action and input
    O-->>P: yes, for this one time
    P-->>X: only if the input is still the same
  else blocked
    P-->>A: reason
  end
  X->>X: run, check the result, write the log
  X-->>A: what really happened
```

## Decisions

**Desktop control: a small helper with UI Automation.** It is a separate C# program with a fixed list of commands (look, click, type, scroll, open an app from the Start menu, and so on). It has no command that takes a path or a command line. It reads Windows' own accessibility tree first and uses pictures as a second source. Each session goes look, plan, act, look again. *Not chosen:* native Node modules (hard to build and sign) and PowerShell (too powerful).

**Background work: in the main process, with an icon by the clock.** Checks and workflows are saved with their next run, so a restart catches up once and never repeats a finished step. *Not chosen:* a Windows service, because it needs administrator rights and hides what runs.

**Gmail and Calendar: Google's official APIs with the owner's own OAuth app.** Sign-in is in the normal browser with PKCE and a one-time local address. Golem asks only for the permissions that were ticked. It checks for changes on a schedule, because push would need a server. *Not chosen:* IMAP with an app password, which gives full access.

**Calendars without a sign-in: an API key or the secret iCal link.** Asked for by the owner. A key only opens public calendars, so private ones use Google's own secret address. Read only. `ical.js` reads the files. A calendar that a connected account shows too is taken from the account.

**Liquid glass: painted once, not blurred live.** `glass.js` paints the big panes on one canvas from the sky picture, with bent edges and limited brightness, and only again when the sky or the layout changes. Scrolling therefore costs nothing extra. Only small floating things use a live lens (an SVG displacement filter as backdrop).

**Supermemory: a second home for memory, not the only one.** `knowledge/supermemory.cjs` compares what should be there with what it sent and sends the difference, so a lost connection repairs itself. The store on this PC stays the original. Documents and web pages go in as search-only material, so nothing is ever learned from text by other people. Facts it worked out reach the AI marked as not confirmed, and passages of outside text are fenced like any other. Every text passes the credential filter first. A lookup may take 3.5 seconds, then Golem answers without it. *Not chosen:* Supermemory as the only store, because an outage or a full free plan would leave Golem without a memory.

**AgentMail: its REST API with the owner's key.** The key is in the vault and only `agentmail.cjs` uses it. What the key may do decides which buttons show. `mail.cjs` treats both kinds of account the same, so the approval for sending is one path. A send carries an idempotency key, so a lost answer never sends twice. Golem's AI cannot delete email or manage inboxes. *Not chosen:* webhooks, which need a server.

**Canvas: its own pages with the owner's sign-in. The token and the calendar link count only before the first sign-in, or when the owner switches back.** All read only. Every date carries `read`, so an old one is never told as a new one.

**Memory: suggestions wait for the owner.** Outside text never becomes a memory by itself. Every memory has a source, versions and an undo.

**Storage: encrypted JSON files instead of SQLite.** The data is a few megabytes and fits in memory. With 5,000 tasks and 2,000 notes the store opens in under 0.1 seconds, a first search takes about 0.3 seconds and later ones about 0.02. Encrypting SQLite would need a native module.

**Phone: a web app served by the PC.** One codebase for iPhone and Android, no app store, no fee, and updates arrive with the PC. The cost: alerts work only from the Home Screen, there is no hotword and no background microphone, and the PC must be on.

**Sync: the PC is the source of truth.** The phone holds a locked copy and a list of changes. Each change has an id and what the phone last saw, so it runs once and a clash is noticed. The relay sees sizes and times, never content.

**Relay: in the owner's own account.** Nobody has to pay for or trust a shared server, and nothing on the PC has to be opened to the internet.

**Changes by ChatGPT: a second repository and a button.** The free plan of GitHub cannot protect a branch in a private repository, and ChatGPT's commits carry the owner's name. So ChatGPT works in a copy, ChatGPT-Workspace. `src/main/workshop/rules.cjs` decides what a change may touch, both in the app and in the jobs. `publish.yml` in golem2 is started by Approve in Golem, or by hand, with the full commit id: it fetches that commit, runs the rules, makes one release commit with `tools/workshop.cjs`, sends it as a file to `build.yml` for all tests and the installer, and only then a last job that runs no new code stores the commit on main and publishes. Afterwards main is copied to the workshop. Going back is the same way with the code of an older version under a higher number. The rules and jobs themselves never go back.

**Copilot.** The SDK is made for an agent that runs commands and edits files. Golem needs only the model, so the SDK runs in its `empty` mode with Golem's own tools and nothing else. A tool call goes out of `chat()` like with every other AI, Golem runs it under its permissions, and the next `chat()` hands the result to the conversation that is still waiting for it; when that one is gone, a new one starts with everything said so far. In `SPECS` it has `code: true`: it can never be Golem's own AI, and `Team.codes()` says who may use it. The version of the program belongs to the version of `@microsoft/copilot-sdk` (GitHub handed it to Microsoft in November 2026; `@github/copilot-sdk` is the old one): change `FILE` in `pack.cjs` together with `package.json`. npm also installs the program for the tests, and `build.files` keeps it out of the installer.

**Films.** The Animation Agent never writes Python, because code from an AI on the owner's PC cannot be made safe. It writes a scene in JSON; everything that can go wrong is found in JavaScript, with words the agent understands, and `stage.py` only does what the plan says. A film is a row of PNG files first and an MP4 last, so it can stop at any picture. Something the owner waits for, such as a test picture or a model, goes first and the film steps aside. The way of drawing is measured once: EEVEE when the graphics card can and is really quicker, else Cycles on the processor. When Blender falls over with the graphics card, Golem changes to Cycles for good. A creation keeps the scene as its text, and the finished files beside it for the newest three versions.

**Photos.** A photo is a scene with one moment and one shot, drawn once with Cycles, more exactly than a film. It goes into the same list, in front of films, and a film steps aside for it and carries on. Its size goes by the memory that is free.

**Two programs.** Blender and Maya get the same plan. Blender makes shapes, physics and pictures of its own; for Maya all of that is worked out in JavaScript first, so that `stage.py` there only sets numbers and draws. Maya draws with its Hardware 2.0 renderer, which needs a graphics card; Arnold would put a watermark on the pictures. Maya writes no MP4 by itself, so Chromium's encoder does it in a hidden window. A grey card shows once whether this Maya writes pictures the way screens show them. The question which program to use is a step that waits (`choose`), beside the one that waits for an approval.

**Repairing what was made.** `creations/repair.cjs` finds out which creation a message wants repaired, and `polish()` in `ai/chats.cjs` always tests that one, whatever the agent said. A change counts only when there is a new version. One that could not be saved is asked for up to three times, the last time as the whole text. `row.problems` holds the real errors, and `crew/results.cjs` passes on those, never only the outcome of the last try. `agents/plan.cjs` puts right what light models get wrong in a plan.

**Departments.** `src/main/agents/team.cjs` holds both teams (`DEPTS`). Apollo keeps the id `orchestrator` and Tutor bot the id `coach`, so projects, lockers and lessons from before still fit. A project stores its `lead`; one without it is Apollo's and may use everybody. `Team.ask()` lets High John (`golem`) ask a lead in a chat that is not kept, with tools that only look things up.

**Update requests: roles and code.** Titan and CodeBot are roles in `src/main/workshop/workshop.cjs`. Every step between them is plain code; the AI writes only the words of a prompt (`prompt.cjs`) and of a summary. `map.cjs` reads the file list of one commit and downloads only files that differ from the ones in this Golem. The states of a request are saved after every step. Later the same chain can build new apps: a request then needs another repository, another prompt and another last step (copying into Creations). The repository is a parameter of `read`, and the rules get a list of files, so only those three parts change. That is not built yet.

## Build

`npm ci`, `npm run helper`, `npm run dist` on Windows with Node 24 and .NET. Versions are pinned in `package-lock.json`. GitHub Actions runs all tests on Windows for every push. A commit message with `[installer]` also builds the installer and tests it: install, take over 2.2 data, kill, install again, remove. `[publish-test]` tries the whole way of a publish with a pretend change, except the last step. Nothing in a commit message can publish: that is only the Publish job.

`safeStorage` calls without `Async` are deprecated and go away in Electron 46. Change them in `src/main/main.cjs` before that upgrade.
