# Feature status

**Works**: built, tested end to end by automated tests, and usable now. **Needs you**: built and tested against a pretend service, waiting for a sign-in or device only the owner has. **Partial** and **Not built** say what is missing.

## Requested capabilities

| Capability | Status | Notes |
| --- | --- | --- |
| Skill files made for Claude | Works | Tested with made-up skills in the real app, and by reading 14 real ones. Not tried: how well Gemini, Copilot or a small offline model follow long ones on the owner's PC. Needs the internet once for Python packages |
| High John knows Golem | Works, needs an AI key | He finds the right part of Golem's map for 125 of 129 test questions. How well he says it depends on your AI: two small models without internet gave 20 of 24 right answers. Texts and video calls were tested with a pretend Cloudflare, Sendblue and Gemini. |
| Offline mode | Needs you | Needs Ollama, a model from the page, and enough free memory. The models were tried with Golem's own chat on a Windows machine without a graphics card; the switch and the download were tested in the app against a pretend Ollama. How fast it is on the owner's PC was not tried. |
| GitHub Copilot for code | Needs you | Needs a GitHub account with a Copilot plan, such as the student plan. Tested with a stand-in, and with the real program and a pretend GitHub. Not tried: a real sign-in, a real plan, a real answer, and what one job costs in credits. |
| Studio: videos, 3D models and games | Needs you | Needs Blender 4.2 or newer on the PC. Tested with a pretend AI, with a stand-in for Blender on Windows, and with real Blender: 4.2, 4.5, 5.0 and 5.3 on Linux, 4.5 and 5.3 on Windows, as its official Python module and not as blender.exe. How good a scene is depends on your AI. Drawing with a graphics card could not be tried; the processor takes over when it fails. Films have no sound. |
| Studio: photos | Needs you | Needs Blender, like videos. Tested with a pretend AI, a stand-in for Blender on Windows, and real Blender 4.5 and 5.3 as its official Python module. Not tried: the owner's PC, the owner's AI writing the scenes, and the normal Blender program |
| Studio: videos in Autodesk Maya | Needs you | Needs Autodesk Maya 2022 or newer, installed and signed in by the owner. Never tried in a real Maya, because that needs the owner's license. Golem's program was tested against a stand-in that knows Autodesk's published commands and options, and the rest of the way, from the question to a film that plays, with a stand-in for Maya. Try Maya on the Studio page is the first real test. |
| Inbox | Works | Email of all accounts and Golem's own updates in one list. |
| Messages from the iPhone | Works | Recent and new texts over Bluetooth, groups by name, answers to one person. Pairing, reading, a new text and sending were tried with the owner's iPhone, through the small check. The page itself was tested with a pretend iPhone. No photos, because an iPhone does not give them over Bluetooth, nothing sent from the iPhone itself, no writing into groups. Needs Windows with Bluetooth, and Phone Link closed. |
| Agent team and projects | Works, needs an AI key | Two teams: Apollo leads Productivity, Titan leads Development. High John can ask either lead. Tested with a pretend AI. How good the plan and the result are depends on your AI, and a project uses several requests of its limit. |
| Round Table | Works, needs an AI key | Jobs across both teams, with a browser for each agent on this PC. Tested from start to end in the app with a pretend AI and a pretend website. How good the plan and the result are depends on your AI. A job of four seats used 10 requests in the test. |
| Who is active, at the Round Table | Works | Every agent that is at work, its browser when you press it, and a tool with which they look in on each other. Voice calls in Golem count too; video calls do not, because they run online. Tested in the app with a pretend AI, a pretend website and a stand-in for Canvas, all at once. |
| Canvas browsers of the Apollo agents | Needs you | You sign in once in School, Canvas. Written after Canvas's public code and tested in the app with a stand-in for Canvas. **Not tried with a real school yet:** a school can change how its pages look, and Google may refuse a sign-in inside Golem. |
| Group Chat | Works, needs an AI key | Every message between agents that passes through Golem, by project. Tested with a pretend AI, Hermes and AgentMail, and with 5,000 messages. Emails that AgentMail sends later on a schedule do not show. |
| Lockers | Works | For every agent. Tested with a pretend AI. |
| Chronos | Works, needs an AI key | Tested with a pretend AI. How good its answers are depends on your AI. The Start project button on a real phone was not tried. |
| Shared memory of Chronos and Gid Bot | Needs you | Your Supermemory key and the switch in Chronos' locker. Tested against a pretend Supermemory. |
| Eshu and Gid Bot | Works | Inside Golem. Scripts, no AI needed. |
| Texting with High John | Needs you | Two Sendblue keys, a Cloudflare token and a Gemini key. He asks Golem on this PC for what is not in his copy, while Golem is open, and sends the answer as a second text. Tested against a pretend Sendblue and Gemini, and in Cloudflare's local runtime. **No real text was sent.** Phone calls are not possible yet. |
| High John looks on the web by text | Works, needs Set up again | Search, cloud browser, photos and screenshots, with rules in Systems, Browser. Tried in Cloudflare's local runtime with a real Chromium, pretend pages, and a pretend Sendblue and Gemini. **Not tried in a real Cloudflare account or with a real text, and the safe search and family filter only as pretend ones.** Without a Tavily key the search has a low limit that is shared, and then Wikipedia is asked. |
| Image Safety & Filtering | Works | Central dashboard for photo-search SafeSearch, always-on filters, custom image restrictions and block attribution. Clearing custom rules leaves built-in protections on. Tested with unit and helper-flow tests. |
| Local Browser content filters | Works | Blocks built-in adult search terms and mature-site domains before loading; owner-added rules persist locally. This does not affect agent Cloudflare browsing or photo search. |
| Texts that do things in Golem | Needs you | The same set-up, with Set up again once for the newest helper, and the switch Let my texts do things. Golem has to be open and the PC awake. Tested against a pretend Sendblue, Cloudflare and Gemini. **No real text was sent.** Pictures in texts are not looked at. |
| High John's memory | Works | Searches everything Golem keeps on this PC. In texts and calls it is off at first and needs the newest helper (Set up again). He knows whether Supermemory is connected and says so. Supermemory is optional. Tested with pretend services. |
| Tutor bot's exact algebra | Works | Plus, minus, times, divided by, brackets and whole powers. No roots of letters, angles or geometry; there he says that he worked it out himself. On calls it needs Set up again once. |
| Home with the galaxy of agents | Works | Shows real activity: answers, project tasks, steps that wait for a yes, background checks and Eshu's emails. One ship for each agent, its newest connection. Up to eight agents of your own fit; whoever works goes first. |
| Menu sounds | Works | Eight sounds for menus, buttons and switches, with a volume and an off switch. Tested in the app by which sound starts when. No real loudspeaker was tried: how loud and how quick they feel is for the owner to say. The end of a video call in the web browser is noticed with a delay of up to a minute or two. |
| Menu use | Works | Counts what you open from this version on. Scripts, no AI. Pages opened from a Windows notification do not count. The switches inside a page, such as Month and Week in the calendar, are not counted. |
| Quick call with High John | Needs you | Only a Gemini key. Tested against a pretend Gemini Live. **No real call was made.** How fast he answers and how long the free plan lasts is up to Google. |
| Video calls with High John, Tutor bot and Chronos | Needs you | A Cloudflare token and a Gemini key. Tested against a pretend Gemini Live with a pretend camera and microphone, and in Cloudflare's local runtime. **No real call was made.** Not Apple FaceTime. Arrows, highlights and rings follow things in filmed tests; they were not tried on a real phone. |
| High John at his desk on video calls | Works, needs Set up again | A figure drawn on the device, with 15 actions at random and a mouth that follows the sound. Tested in a real browser window with a pretend camera, pretend Gemini and made-up vowels, at phone, sideways and wide sizes. **No real phone and no real call was tried**, so how smooth he is and what he takes from a battery is not measured. Only High John has one. |
| Chronos on a call | Needs you | Looks things up with Google's search in Gemini. Whether your Gemini plan allows that, and what it costs there, is up to Google. Tested with a pretend search. |
| A GoPro on calls | Needs you | A HERO8 Black to HERO13 Black, GoPro's Webcam app and a USB cable. Tested with pretend cameras. **No real GoPro was tried.** |
| List of calls and token counter | Works | Voice calls in Golem and video calls. The tokens are what the AI provider reports. Only the words are kept. |
| Email from Eshu | Needs you | The key of the AgentMail account that has Eshu's inbox, your address and the switch, all in Eshu's locker. Tested against two pretend AgentMail accounts. No real email was sent. |
| Writing to Chronos, approving by email | Needs you | Their inboxes in your AgentMail, and a password for Gid Bot. Eshu has to be set up. Tested against a pretend AgentMail, with faked, old, repeated and wrong answers. No real email was sent. |
| Gid Bot approves alone | Works, off | Six kinds of changes to your own lists. |
| Briefing for Athena | Works | Handed over when Athena runs and Golem is unlocked, and saved as a note. |
| Athena, installed and updated by Golem | Works | Tested on real Windows with a stand-in for the old Athena: updating, a failed start, going back, removing, and a first install with the download. The stand-in is not the owner's own old Athena. |
| Athena does a repeated job once and scripts the rest | Works | Tested in the real app with a pretend Gemini, with real files, and pages of the test. Not with your own Gemini key, and not in your own apps. |
| Athena's conversations | Needs you | It needs your Gemini key. Whether a sentence is meant for it was tested with a pretend Gemini, not with real voices. |
| Golem's habits | Works | 26 working and coding skills that come with each update. Tested with a pretend AI and a pretend Supermemory. How much better the answers get with a real AI has not been measured. |
| Update Requests (changes by ChatGPT) | Needs you | Request, prompt, email, watching, checks, approval, merging and publishing. Tested with a pretend ChatGPT, mailbox and GitHub. Needs the copy ChatGPT-Workspace, ChatGPT connected to it, and two keys. The real ChatGPT received a request and saved code on its branch; no request has gone all the way yet. |
| Notes | Works | Typing, pasting, dropping and files were tested in the real app, also ending it by force. The camera was tested with the pretend one of Chromium, not with a real webcam. |
| Reading written notes | Works, needs an AI key or the bigger offline model | Tested with a pretend AI. How well real handwriting is read has not been measured. |
| Creations | Works, needs an AI key | Documents, code, web pages and SVG pictures with versions, like Claude's artifacts. Tested with a pretend AI. React components and Mermaid diagrams have no preview, and a page has no internet. |
| Links to everything the agents made | Works | One list, shown as links in chats, projects, the Group Chat and the Round Table, and as the page Agents, Creations. Tested with a pretend AI team. Things made in a connected app show only when the app gives back a web address. |
| Creation boost and AI per project | Works, needs an AI key | Tested with pretend services, among them Google's answers at a used up limit. No real key was tried. The names of the free models change; when one is gone, Golem uses the next. |
| Testing what it made | Works, needs an AI key | Runs up to ten checks written by the AI from your request, and finds errors, empty pages, endless loops, wrong widths, UTC dates and missing labels. A check can be wrong or miss something. Tested with a pretend AI and a real answer of CodeBot. |
| Fix with Claude | Works | You copy and paste; Golem does not talk to Claude itself. Tested with a pretend answer. The notes help the AI, they do not retrain it. |
| Browser in tabs | Works | Inside Golem's window. Tested with a small website of its own, not on real websites. Full screen for videos was tested with players of that website on Windows, not with YouTube. Downloads and pop-up sign-ins were not tested. |
| Threads in the Group Chat | Works, needs an AI key | What an agent thinks and does for a message, live and afterwards, and writing to it there. Tested with a pretend AI. What can be read of the thinking depends on the service; OpenAI, xAI and offline mode give none. |
| Tab groups in the Browser | Works, sorting needs an AI | By hand, by account and by asking an agent. Tested in the app with small pages and a pretend AI, and with the two models of offline mode. How well they are sorted depends on your AI. Dragging was tested with a pretend mouse. |
| Side chat with the open page | Works, needs an AI key | Researcher, Chronos and Apollo. Tested with small pages and a pretend AI. A page drawn as a picture needs an AI that can see. |
| Browser accounts | Works, one check open | Separate sign-ins were tested with a pretend website. Google's own page opened with the address filled in; signing in to a real account was not tried, and Google may refuse it. |
| Passwords and autofill in the Browser | Works, not tried on real websites | Tested with a pretend website, a pretend export file and a pretend Chrome profile. Websites with unusual sign-in pages may not be recognised; then copy the password. Golem does not save typed passwords by itself. |
| People and addresses | Works, the directory needs the school's yes | Finding names was tested with made-up people. Google Contacts and the directory were tested with a pretend Google. |
| Email | Needs you | Your Google sign-in for each account. Reading, searching, every button of the list and of an open email, labels, rules, the away reply, drafts and sending were tested against a pretend Google and a pretend AgentMail. No real mailbox was changed. Google has no way for other apps to mute, report phishing, send later or delete for good. A school can block its account. |
| Word, Excel and PowerPoint files | Works | Text, tables, pictures, lists and slides, in the look of the file. Charts, drawings made of many shapes, and videos in slides are left out. The old kinds (doc, xls, ppt) can only be saved. |
| Progress, targets and the check before work is due | Works | Needs the agents in Canvas or an access token to know what is turned in. Linking a Google Doc needs Google Docs in Plugins, and is not tried with a school account. |
| Idea to project, with CodeBot or ChatGPT | Works, needs an AI key | Golem does not talk to ChatGPT itself. You copy the prompt and paste the answer. |
| Research notes | Works, needs an AI key | Kept in Knowledge, shown under Productivity. |
| Grade this, beside a page in the Browser tab | Works, needs an AI key | Not tried with a real Google Doc or Canvas's own editor. A school can switch off downloads of a document; then it sees only a picture of the screen. |
| Rubrics and GradeBot's check | Works, needs an AI key | Rubrics come from Canvas, by the agents or an access token, or are pasted. How well it judges depends on your AI. Compare it with graded work first. Not tried with a real Canvas rubric. |
| Calendar page | Needs you | Needs a connected Google account, a secret link or Canvas. Tested with pretend calendars only. Not tried with a real Google account: whether days that were moved or removed by themselves survive a new time for the whole series. |
| School, Grades, Planner | Works | Rebuilt from Golem 2 with the same data. |
| Usage | Needs you | Your keys. Tavily and Steel answer Golem, but no real key has been tried. Google offers no way to look up Gemini usage with a key, so Golem counts its own requests, by where they came from and by model, and links to Google. Gemini's free limits come from other sites until Google names one. The total adds Golem, texts and calls, Crew and Athena. Crew's count was tested with a small pretend Crew that begins the way the real one does, not with the owner's own copy; the owner has to press Count Crew once. The helper for texts and calls counts from version 11 on, after Set up again; tested with the pretend Cloudflare and Gemini. Athena's count is read from its own file; tested with a made-up file. |
| Chat that can act | Works | Needs an AI key. Shows each step, asks first, can be stopped and undone. |
| Visual automation builder | Works | Mail, calendar and Canvas triggers need those accounts. "App launch" is one of the triggers; free browser events are not. |
| Knowledge Hub | Works | Full text search on the PC. "Search by meaning" asks the AI for related words; there is no vector index. |
| Memory review, versions, conflicts | Works | |
| Research assistant | Works, add a free search key | Web search itself has not been confirmed live: the online check hit Tavily's limit without a key. Quotes are checked against the page. Does not run pages that need JavaScript, and does not pass sign-ins, paywalls or robots rules. |
| Computer control | Works, one check open | The real helper is tested on Windows with Notepad. Taking over with a real mouse has not been tried by a person. |
| Voice, push to talk | Needs you | Tested with pretend sound, also on Windows, and Windows' speech with a spoken recording there. A real microphone has not been tried. |
| "Hey Golem" | Experimental, off | Not tested with a real voice. |
| Investments and the Investment bot | Works, add a free price key | High John can add a stock you say you bought; tried with a pretend AI and pretend texts. Tested with a pretend market of made-up companies. The SEC and GDELT are asked for real in the online check. Alpha Vantage has not been tried with a real key, and no research on a real company has been reviewed by a person. |
| Bridge against bots | Works | Whole deals played by the tests. No bridge player has judged how well the bots play. |
| Recruiting Center | Works | Live college sites and the live Scorecard answer in the online check, but no full research on real colleges has been reviewed by a person. |
| Reminders, briefings, checks | Works | Runs while Golem is open or by the clock. Not when the PC is off. |
| Supermemory | Needs you | Your Supermemory key. Sending, following changes, lookups in chat, forgetting, bringing back and deleting were tested against a pretend Supermemory. Not yet tried with a real key. |
| Hermes | Needs you | Your own Hermes Agent with its API server switched on. Tested against a pretend Hermes only. |
| When Golem speaks up | Works | Score, limit per day, quiet times, briefing, check-ins, conflicts, watches, open loops, learning. Tested with pretend days, not yet over real ones. |
| AgentMail | Needs you | Your AgentMail key. Reading, searching, labels, spam, trash, drafts, sending, sending later, files and managing inboxes were tested against a pretend AgentMail. Not yet tried with a real key. |
| Gmail and Google Calendar | Needs you | Your Google project and sign-in. Tested against a pretend Google. |
| Search bar | Works | Finds settings, tools, plugins, tabs, chats and Windows Settings pages. It matches words, not meaning. A school can block some Windows pages. |
| Plugins | Needs you | Your sign-in at each service. Installing, making, saving, libraries and signing in were tested end to end with pretend plugins, libraries and services. A live check used the real services without an account. Not tried: what each service does after you sign in, Golem with Claude's real libraries, a file saved by Golem in Claude itself, and the Zapier route. |
| Drive tab with Docs, Sheets and Slides | Needs you | Your Google sign-in. Tested against a pretend Google that keeps places and versions like the real one; no real file was opened or changed. Comments, suggestions, sharing, charts and pictures stay on Google's own page. A Doc with suggested changes can only be read. A Sheet shows its first 52 columns and 3000 lines. A school can block its account. |
| Google Drive, Docs, Sheets, Slides, Tasks for agents | Needs you | Your Google account. Google's servers answer Golem, but no real account has been connected yet. |
| Google Calendar by API key or secret link | Needs you | Your key or links. Read only. Tested against a pretend Google and with Google's own public holiday calendar. |
| Canvas | Needs you | The agents' browsers, for all of Golem once you signed in there. The calendar link and the access token are kept and can be switched back on in Systems, Accounts. Canvas emails add announcements and scores. |
| Turned-in check | Needs you | The agents in Canvas or an access token, or it asks you. Tested with a pretend Canvas, not with a real school yet. |
| Phone app and sync | Needs you | Tested in a phone-size browser and with the relay in Cloudflare's local runtime. **Not tried on a real iPhone or Android phone yet, so do not count on it before you have.** |
| Phone alerts | Needs you | Encryption is tested. Arrival through Apple or Google is not. |
| Penthouse removal | Works | See [PENTHOUSE_REMOVAL.md](PENTHOUSE_REMOVAL.md). |
| Encrypted storage, vault, move from 2.2 | Works | Also tested with the installed app and the real Windows key store. |
| Backups, restore, crash and upgrade | Works | Tested on Windows with the installed app: killed, installed over, removed. |
| Installer | Works | For one user, no administrator rights. |
| Updates by itself | Needs you | Tested on Windows from an old version to a new one. Needs a read-only GitHub key once. Each update downloads the whole app, about 140 MB. |
| Signed installer | Not built | Needs a paid certificate. |

## Screens from Golem 2

Version 4.0 removed them. School, Grades and Planner were rebuilt. Golem Home, Lacrosse HQ, Basketball, WBA Investor, Food, Cars, Krillion, Highlights and the old Projects and Workspace have no page any more. **Their data was not deleted:** it stays encrypted on the PC and in backups, and Golem still uses the training and tournament lists in chats and reminders.

## Known limits

- Everything outside the PC depends on somebody else's service: limits, prices and rules can change.
- Search without a key uses Tavily's free access, which is limited. In the last online check Tavily answered that the limit was reached, so expect to add a free key for research to work reliably. Your search words go to Tavily. A free key raises the limit. Brave and SearXNG are other choices.
- The College Scorecard allows a few dozen searches an hour without a free key of your own.
- Slack, Zoom, Dropbox, Box, Figma, Gamma, Calendly and Asana only let in apps they approved themselves, so Golem cannot connect to them directly. Hooks, local servers and scripts inside plugins do not run, on purpose.
- Google has announced that from February 2027 AI assistants from outside should reach Gmail and Calendar through its MCP servers. Golem's own Gmail and Calendar still use the older way and should move before then.
- Golem is a privacy-minded app, not a safe. Someone who can use your unlocked Windows account can get at what you can get at.
- AI answers can be wrong. Research shows its sources so you can check.
- The security review was done by the same author as the code. Nobody independent has looked at it.

## Costs

Everything can run for free: Gemini's free tier, Ollama, Tavily, a Google Cloud project, College Scorecard and Cloudflare Workers all have a free level. The paid AI providers bill you directly and only if you add their key.
