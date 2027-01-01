# Threat model

Reviewed for 3.0.0 on 2026-12-22. The review was done by the author of the code, so treat it as a careful self-check and not as an independent audit.

## What is protected

Personal data (memories, chats, school, training, recruiting), account sign-ins and keys, the ability to act (send, click, change), and Golem's own rules.

## Who or what could do harm

| Threat | What stops it | What is left |
| --- | --- | --- |
| Text on a web page, in an email, a document, Canvas or on the screen gives Golem orders | Outside text is fenced and marked. Permissions are decided by code, not by the AI. After outside text was read, every change asks. Golem then opens only addresses it has really seen, so a page cannot make it leak data in a made-up link. | The AI can still be talked into a wrong answer. Search words chosen by the AI go to the search service. |
| The AI invents an action or a result | Only listed actions with a fixed input shape exist. Success is reported from the result. Email counts as sent only when Gmail shows it. | |
| A designed email runs something, or tells the sender that it was read | Its page is built again from a list of allowed tags and styles, and shown in a frame without scripts, forms or a way to Golem. Pictures from the internet are held back; when shown, Golem fetches them without cookies and only from public addresses. An email that looks like a sign-in code is hidden until the owner asks | The sender's server still sees that somebody loaded a picture, when it is shown |
| A change in the mailbox goes wrong | Delete means Trash. Nothing in Golem deletes email for good, and Golem has no permission for it at Google. Each change is kept with what was there before, so it can be undone. Agents can change labels only after a yes, one email at a time | A rule of the owner's own can send new emails to Trash |
| A press in the Drive tab goes wrong, or its permission is misused | Three permissions, each asked for only when a press needs it. The largest covers the whole Drive, because Google has no smaller one for renaming or the bin of files Golem did not make; Golem's code only has five presses for it and none that deletes for good. The bin asks first. A Doc is changed letter by letter against the version that was read, so nobody else's words are written over. Every change is in the activity log. Agents cannot use the tab's channels; their own Drive tools ask each time | A program that takes over Golem could use the permission. Whoever wants less says Not now and does those five on Google's page |
| A yes is reused for something else | A yes covers one run of exactly the input that was shown, and ends after 15 minutes (24 hours in a workflow). | |
| A script gets into the window | Sandbox, no Node, strict content policy, no internet from any page, no HTML from text, only known channels, sender and input checked | A flaw in Chromium itself. Keep Electron current. |
| Somebody copies the files | AES-256-GCM. The key is locked by Windows to this account. Every file is bound to its name. | A program that already runs in your account can ask Windows for the same key. |
| Somebody at the unlocked PC | Sentry lock with your own PIN hides the window and stops the computer session | It is a screen, not a safe. Lock Windows too. |
| Somebody may look, not touch | Frozen (Ctrl+Shift+L): the main process refuses every call that is not on a list of reading ones, websites get no clicks and no keys, and the PIN ends it | Everything can still be read. Approvals by email from your own address, and from your paired phone, still count |
| A stolen phone | Phone lock, a key that cannot be copied out of the browser, disconnect from the PC at once | What was already on the screen or in the copy until the phone calls again |
| A stranger on the relay or the Wi-Fi | Everything is sealed end to end. Pairing needs the code, a matching number and Allow. Copied messages are refused. The relay takes only the PC with its token. | They can see that messages pass, when and how large, and can block them |
| Someone guesses a pairing code | 12 characters out of 30, 5 minutes, 5 tries, one phone | |
| A web page in the browser reaches into Golem or another account | Each tab is a sandboxed view without a bridge to Golem. The only thing it may ask for is the whole screen, after a press or a key, for the tab in front. Only http and https open. Each account has its own storage. The lock hides the pages | A flaw in Chromium itself. Keep Electron current. Whoever uses this Windows account can use the sign-ins, as in any browser. |
| A web page that an agent opens at the Round Table, or in a chat while the owner watches | The agent's browser is hidden and sandboxed, has no bridge to Golem and no permissions, and starts empty: none of the owner's cookies. It only reads. Forms, downloads and addresses on the home network are blocked, also after a redirect. After an agent has read something from outside, it opens only addresses that a search or a page gave it. What pages say counts as outside text for everybody who gets it, so steps that change something ask | A page can still lie, and an agent can believe it. Read results before you act on them |
| A photo that came with a text, for the conversation in Golem | Only from the owner's signed texts or the owner's own helper. https only, no address on the home network, 25 MB at most. Its first bytes decide what it is, and only pictures are kept, as encrypted files. The window gets no address, and no AI gets the picture | A broken picture is still drawn by Chromium, in a page that can load nothing else |
| A web page or a photo that High John opens for a text | The browser runs at Cloudflare, starts empty and is signed in nowhere, and downloads are refused. Code decides what opens: pages from a search, or a website the owner named in a text; no addresses without a public name. What pages say is marked as information. After reading one, that answer cannot ask Golem, add a memory or cancel anything, and links that no search gave are taken out. A picture goes out only from a safe search, from a website that Cloudflare's family filter lets through, without explicit words in the search, the address or the page, and only as a JPEG that the browser drew itself. The owner's own rules come on top, and none of them switches this off. It lies for an hour at an address with 192 random bits, and after that only the PC gets it, with its key, until it has it | The AI can be talked into a wrong answer, and no one looks at the picture itself: a bad one on an ordinary website can get through. The family filter learns the names of the websites. Search words go to Tavily or Wikipedia. Whoever got the address of a picture could open it for an hour |
| The camera sees more than it should, or a picture of notes gives Golem orders | The camera runs only while its view is open and in sight; it stops when a picture is taken, the view closes, or Golem locks or freezes. A picture goes to an AI only after a press, or a yes for that very provider, and never from a private note. What was read is text beside the picture, marked as outside text for every agent, and the reading itself has no tools | What the picture shows goes to the provider the owner chose |
| Words of other people in the iPhone's messages | They are only ever shown as text. No AI gets them: no action, memory, search, notice or backup reads them, and High John sees the page as private. Sending needs the owner's press, goes to one address that was checked twice, and a doubtful one is never sent again by itself. The log and the record of what Golem did have no names, numbers or words | A link in a text opens in Golem's browser when the owner clicks it. During a computer task or for Athena, a program that takes pictures of the whole screen sees what is on it. |
| Another device near the PC pretends to be the iPhone | Golem connects only to the paired phone the owner chose, over an encrypted and authenticated line | Whoever holds the unlocked PC or phone |
| An agent changes something in the owner's Canvas, or somebody gets at the sign-in | The owner signs in by hand on the school's own page, in an account of Golem's Browser. Golem never reads the password or the cookies. The agents' browsers share only that account's storage on this PC. They open a fixed list of kinds of page of that one school with GET, and nothing else: no quizzes, submissions, messages or settings. Every request that would send something is cancelled, also from Canvas's own scripts; only GraphQL questions that hold no change pass. Frames of other websites stay out. They stop at a sign-in, a check for humans, a refusal or another address | Reading leaves traces: a page counts as opened by the owner, and an announcement can show as read. What an agent reads in a chat goes to the AI |
| One agent sees what another one should not | An agent can look at the page another one has open. A page in Canvas shows only to agents whose permissions and locker let them open Canvas themselves; the others hear that it is Canvas, without a title or an address. A page opened for a private chat shows to no agent and is forgotten with the answer. Search words are not passed on, and addresses go without what stands behind the question mark. What an agent learns from Canvas this way counts as Canvas for its result at the table. A result with something from mail, calendar, Canvas, files, memory or plugins goes only to agents whose locker is open for that area. Keys never reach any agent | An agent can repeat something private in its own words in a result. Then the area still holds, because it is counted for the whole result |
| A page sends Golem to the home network | Private addresses are refused at the moment of connecting, on every redirect | |
| A malicious update or package | Versions pinned with checksums, `npm audit` on every push for what ships, app file integrity check. Updates come only from this repository's releases over HTTPS, must match the SHA-256 GitHub lists, are checked again before they start, and start only when the owner presses Restart | The installer is unsigned, so whoever controls the GitHub account controls the updates. Use 2-step verification there. The GitHub key in Golem can read the code and its copy and start jobs; it cannot change code. Classic keys are refused. |
| Something on the PC uses the line between Golem and Athena | A named pipe of this PC with a random name. Both sides prove a key that is new at every start and is kept in Athena's own folder, and it is never sent. A web page cannot open a pipe, and another Windows account cannot read the key. Only a fixed list can be asked: how it is, talk, sleep, settings, guide, note, locked or not, close. Nothing on it clicks, types, sends or allows | A program that already runs in your account can read the key. It could then open the microphone conversation, which shows on the screen, read whether Athena is busy, or give it a false note. Notes are marked as text from outside |
| A changed Athena is put in place | Every file is compared with a SHA-256 inside Golem's sealed code, before and after copying. The runtime comes from Electron's releases and must match its SHA-256 | Once it is in place, a program that runs in your account can change it, as with any app installed for one user. Golem notices another version, not a changed file |
| A script of Athena does something many times that was wrong or not wanted | It is made only from steps that were done and seen to work for the first one, with values in their places, and it cannot run commands. Every step asks as it would by hand. Sending, posting, submitting, buying, signing in, installing and voting are never scripted. Deleting shows every file on one card, and the OK is for exactly those. It stops at the first one that is different, at a check for people and at a limit. Words in the list stay words: they never become keys, steps or commands | What was typed or pressed inside another app has no undo of its own. A button without a name is not recognized as one that sends |
| Athena's own work with files | Only inside the person's folders and other drives, not Windows, programs, app data, hidden files or links. No file is replaced, and none becomes a program. Every change is looked at afterwards and can be taken back, except the Recycle Bin, which asks first | A file that another app changes at the same moment |
| Somebody else in the room talks to Athena | In a conversation, sentences are judged by the sound, the screen and the talk so far. Sending, buying, deleting and reading out what it remembers ask on the screen | It cannot tell voices apart |
| A bad change from ChatGPT, or someone in ChatGPT's place | ChatGPT only gets a separate copy (ChatGPT-Workspace) without keys. Plain code refuses changes to the updater, the packages, the jobs on GitHub and the rules themselves, hidden characters and key-like text. It marks changes to security, keys, permissions, existing tests, new addresses, new channels and everything the prompt did not name; these need a second yes. The publish job runs these rules again from main. All tests run in the workshop and again before publishing. The owner approves one exact commit. The job that may write runs none of the new code. Golem can read GitHub and start the Publish job of main, nothing else. No agent can approve; only the button can | The rules read text, so a misleading label or a button moved to a bad place can pass them. The owner has to look at the change. ChatGPT must not be connected to golem2: its commits look like the owner's |
| A file in an email or in Drive is harmful | It lies in memory under a random name and is gone when the viewer closes. The first bytes decide what it is, not only its name. Only pictures, video, sound, text and Office files are shown, with a policy that lets nothing run. An Office file is read beside the app with limits on time and memory, and only its words, layout and pictures come through: no macros, no links to other files. A PDF is drawn in a frame of its own: another origin, no bridge to Golem, no internet, no scripts of the file. Programs are never opened, and saving one asks | A flaw in Chromium or pdf.js. A saved file is outside Golem's care |
| A link in an email lies | Its real address is on it, words that name another address say so, and only http and https open, in the Browser that has no bridge to Golem | A real-looking page can still ask for a password |
| Emails that go out by themselves | One switch, with its own question, allows only the prompts of update requests, only to one address. The program picks the text and the address, no agent does. Every prompt is marked on the disk before it is sent, and carries a fixed number, so it goes out once. A request from a chat waits for the owner's Send. Keys are taken out of the text | Who can read that inbox can read the prompts, which describe Golem's code |
| Computer control does the wrong thing | Plan first, heavy words on a button always ask, terminals and password managers refused, stop key, stops on your own mouse or keyboard | A button without a clear name can fool it. Watch it. |
| Data loss | Previous copy of each file, daily locked backups, exports with a passphrase, backup before big changes | If Windows is reinstalled and there is no export, the data cannot be opened |

## Permission matrix

| Area | Reads (0-1) | Drafts (2) | Can be undone (3) | Always asks (4) |
| --- | --- | --- | --- | --- |
| Own lists | Hand a job to the Round Table, Suggest a memory, Look at your day, Search memory, Search your Knowledge, Show me a notification, List open tasks, List school deadlines, Make a briefing, Look at your colleges, Look at one college | - | Add a task, Update a task, Add an assignment, Tick off an assignment, Log training, Add a tournament, Add food you made, Study timer, Set the day type, Save a note, Save a web page, Track a college, Update a college | - |
| Computer | Prepare a computer task | - | Click on this PC, Drag on this PC, Type on this PC, Press keys on this PC, Scroll, Open an app, Open a web page, Switch window | Click on this PC, Drag on this PC, Type on this PC, Press keys on this PC |
| Web | Search the web, Read a web page, Look around the table, Look in on the others, Use its own browser, Research a topic, Search the College Scorecard, Research a college program | - | - | - |
| Email | Search email, Read an email conversation | Prepare an email draft, Draft an email to a coach | Change email labels | Send an email |
| Calendar | Look at the calendar | - | Add a calendar event, Move or rename an event | Remove an event |
| Canvas | Look at Canvas, Look in Canvas itself | - | - | - |

Start levels: computer 0, everything else 1. Highest level the owner can set: own lists 3, computer 3 (only inside a session that was started), web 2, email 2, calendar 2, Canvas 1. So email labels and calendar changes always ask, whatever the setting. A phone can change your own lists and answer approvals. It cannot change permissions or settings.

Windows permissions: microphone only while the microphone light is on. Camera, location and screen sharing through the browser engine are refused.

## What leaves the PC

| To | What | When |
| --- | --- | --- |
| Your AI provider | The question, matching memories and notes that are not private, text it was asked to work on, screen pictures during a computer session, sound when you talk | Only when you use it. In offline mode only a model on this PC is asked. |
| GitHub Copilot | The same as your AI provider gets, for the agents and projects that use it | Only after you connected it and picked it for them. Never in Offline mode |
| npm, where GitHub keeps its programs | A request for one fixed file | When you press Connect GitHub Copilot |
| Search service | Search words | Search and research |
| Websites | A normal page request that says it is Golem | Search and research |
| Google Drive, Docs, Sheets and Slides | Your search words, and what you type or press in the Drive tab. The names of the files in the last lists are kept sealed on this PC | When the Drive tab is open |
| Google, Canvas, College Scorecard | What the feature needs | After you connect or use it |
| Sendblue, your own Cloudflare account and Google Gemini | Your texts with High John. Cloudflare also holds the Sendblue and Gemini keys as secrets, and a copy of your schoolwork, calendar and tasks | After you set up Systems, Texting and calls. Each part of the copy has a switch |
| Sendblue and your own Cloudflare account | What you text Golem to do, its answers, and its questions with their codes | While Let my texts do things is on |
| Your AI provider | In the browser's side chat: the text of the open tab, or a picture of it when it has no text | Only when you press Send there with Use this page on. Never a Google sign-in page, and never a picture of a page with a password or card field |
| Your AI provider | The names and websites of all open tabs and the names of their groups, without email addresses. No full address and no text of a page | Only when you ask there to sort or group your tabs. In offline mode it stays on this PC |
| ChatGPT, by your own hand | The prompt that CodeBot wrote, or the code and what is wrong with it | Only when you copy and paste it yourself |
| Google | Asks for the one document that you linked to an assignment | When you link it, at your targets and before it is due |
| Your AI provider | That linked document and the rubric | Before it is due, only for an assignment where you switched on Let GradeBot check it |
| Your AI provider | In the Browser tab: your selected text, your Google Doc, the text in the editor or a picture of the page, with the rubric | Only when you press Grade this. No picture of a page with a password or card field |
| Your AI provider | Your work and the rubric, when you press Check it | Only then. The work itself is not kept in Golem, only what the check said |
| Google Gemini | In a call with High John from Home: your voice, and what his tools look up for him, such as your plans, your memories and answers from the rest of Golem, and the words on a page of Golem when he looks at it to help you there | Only during a call that you started |
| Your own Cloudflare account and Google Gemini | In a video call: your voice, one picture a second while the camera is on, and the copy of your plans when you ask about it | Only during a call that you started |
| Your own Cloudflare account | The goals of your projects and your research notes, for calls with Chronos | Only after you switch on Projects and research notes |
| Google's search, through Gemini | A question that Chronos looks up during a call | Only on a call with Chronos, at most ten in one call |
| Your own Cloudflare account and Google Gemini | A map of Golem's pages, settings, agents and files, and what is switched off, not connected or did not work last. Without names, contents, addresses, keys or agents you added | After you set up Systems, Texting and calls, until you switch off How Golem works there |
| Your Cloudflare relay, Apple or Google push | Sealed messages only | After you set up a phone |
| AgentMail, to your own address only | Everything Golem emails you, from Eshu's inbox: work that is due, questions that need your yes, finished projects, answers, and what you ask an agent to email you | After you add Eshu's key, type your address and switch the inbox on. Each kind has its own switch |
| Supermemory, a space of its own | The Group Chat without keys, passwords and sign-in codes | After you switch shared memory on in Chronos' locker |

There is no telemetry and no crash report upload.

## Offline mode

- While it is on, every request to an AI goes to Ollama on this PC. `ai/service.cjs` is the one place that decides it, and a guard around all of Golem's own web requests also refuses the addresses of the AI providers and of Supermemory. A test runs chats, projects, the Round Table, the Crew and the checks with keys saved, and expects not one such request.
- Golem talks to Ollama at 127.0.0.1 only. Ollama also offers models that run on its makers' computers under that same address; those are left out by name and by their remote address, and Golem starts Ollama with them switched off.
- The owner installs Ollama. Golem fetches only the models on its own list, after a press on a button that says how big they are. Ollama checks each piece against its fingerprint.
- It does not cut the PC off from the internet. Mail, calendar, Canvas and web search go on when there is a connection. Athena and the helper for texts are separate programs that use Gemini themselves.
- A small model follows orders hidden in a web page or an email more easily. The same rules hold as online: once something from outside was read, changes wait for the owner's yes.

## The browser's tabs

On leaving the Browser its pages are closed, so no website goes on running behind Golem. Two kinds stay for a while, hidden and without sound: a page that says it has unsaved work, and for ten minutes a page with a field for a password or a code. The addresses and names of the open tabs are kept in Golem's encrypted data for the next start. Where a tab had been before and what was typed into it stay in memory only, and end with Golem. The groups of the tabs are kept with them. **End session and close all tabs** deletes all of it. Frozen, Golem shows the tabs that were open, and no other page opens.

A page that fills the whole screen could draw a Golem of its own there and ask for the PIN. So Golem puts the name of the website and the way back above it for four seconds, in a view that the page cannot cover. Locking, freezing, another tab or menu, and a question of Golem end full screen at once, and a hidden browser of an agent never gets it. `tests/unit/browser.test.cjs`, `tests/e2e/phase9141.cjs`.

## Passwords, people and what comes from Chrome

What could go wrong, what stops it, and the test that tries it. L is `tests/unit/logins.test.cjs`, P is `tests/unit/people.test.cjs`, E is `tests/e2e/phase90.cjs`.

| What could go wrong | What stops it | Test |
| --- | --- | --- |
| A copy of a website gets a password | The address has to be the saved one exactly, with name, port and protocol. A name saved without https may be filled on the same name with https, never the other way. The check runs before the PIN and again right before the filling. | L exact website, E |
| A hidden field or a frame of another site collects it | Only the page itself is looked at, never a frame. A field counts when it can be seen, is on top, and is large enough. It is checked again in the moment of filling. | L page that changes, E |
| A website, script or agent starts a filling | Golem needs a real press of the mouse or a key in its own window within the last three seconds. No agent has a tool for it. High John's hands, computer control and a frozen or locked Golem are refused. | L no press, P no tool, E |
| An agent reads a password from the page after it was filled in | The text an agent gets of a page never holds what is in its fields. After a filling it gets no picture of that tab either, until the tab goes to another page. | `tests/unit/browser.test.cjs` after Golem filled |
| Someone at the unlocked PC reads them | Without a PIN Golem keeps none. Showing and copying ask for the PIN each time, filling when it was not typed for a while, or each time. Wrong PINs are held up like at the lock screen. | L the PIN, E |
| A picture of the screen, a clipboard history | The window stays out of screenshots on Windows while a password shows, and hides it after 20 seconds and on locking. A copied one is marked as not for the clipboard history or the cloud, and goes after 45 seconds, on locking and on closing. | L the clipboard, E; the mark for Windows only on Windows |
| The data folder is copied | Each password is locked by Windows for this account (DPAPI) inside the encrypted store. They are in no backup, no export, no log and no error. | L on the disk |
| The file from Chrome stays behind | Golem names it on the page until it is deleted or you say that you took care of it. Deleting asks first and happens only if the file is still the same one. | L Chrome's file, E |
| The file brings in cards or ID numbers | Entries that look like a card number or a social security number are left out and counted. The same check looks at what was typed into forms. | L card and ID numbers, L a Chrome profile |
| Golem works around Chrome's protection | It never opens `Login Data`, `Cookies` or any key of Chrome. It reads bookmarks, settings, addresses and the form list only, after a press, and keeps what is ticked. The file with the addresses also has a table of locked cards; that table is not read, and the copy of the file is deleted at once. A profile that a school runs is marked. | L a Chrome profile |
| An unencrypted page sends the password in plain text | Golem says so and asks, each time. | L unencrypted page |
| Names of classmates get out | The list is encrypted, in no backup, and no agent, AI, helper or phone gets it. High John's look at a page skips the parts that show it. | P by hand, P no tool, E |
| An email goes to the wrong person | Golem only suggests. Names that are nearly the same are marked and both shown. An address one letter away from a known one gets a question. | P people of the school, E |
| Golem asks Google for too much | Two permissions of their own, contacts and directory, both only for reading and both off until ticked. When a school says no, Golem says so and asks again only a week later or on a press. | P Google Contacts |

What stays: a program that runs in the owner's Windows account can ask Windows for the same key and can read a page after a password was filled in, as with every password manager on the PC. A website that was itself taken over gets what is filled in there.

## The X tab

It is the same sandboxed view as a tab of the Browser, with a storage of its own (`persist:golem-x`, without a disk cache). The sign-in cookies stay there until the owner signs out. Where it goes is held in memory only: `src/main/xtab/xtab.cjs` gives the browser a store that is never saved. Links to other websites open in a storage in memory. No action, agent or side chat gets the page. X, the network and whoever manages the PC can still see the visit, and the app says so.

## The side chat in the browser

What a page says reaches the agent marked as outside content, so it cannot give orders. After reading a page, every change an agent wants to make is asked about first, and it may not open an address that only the page named. The text of a page is not kept in the chat.

One question looks at more than the open tab: when the owner asks to sort or group the tabs. Code looks for that in the owner's own words (`wants` in `tab-sort.cjs`), never an AI and never a page. The AI then gets the names, the websites and the groups of the open tabs, with email addresses and keys taken out, and nothing else: no address, no page, no memory, no earlier chat and no tools. A website chooses what its tab is called and could write an order there. All the answer can do is put numbered tabs into groups with a short name, so the worst is a wrong group, which Undo takes back. It cannot open, close, move to another account or read a tab. The log says how many tabs were sorted, not which. Grouping by account asks no AI.

## Texting with High John

The number can be written to by anybody. The helper takes a call only with Sendblue's signature over the exact text and a time within five minutes, answers each message once, and answers only the owner's number, never a group. A sender number can be faked by text, but the answer still goes to the owner's phone and to nobody else. The helper itself can change nothing in Golem: what should be saved is only offered there. With "Let my texts do things" on, Golem on the PC does what a text asks, see below. Titles from Canvas and calendars reach Gemini as marked information.

With that switch off, a question that needs Golem waits in the helper until Golem on the PC fetches it, with the key only this PC has. Nothing online can open a connection to the PC. Golem keeps one line open to the helper, and the only word that counts on it is "ask", which means: come and look. The answer is made in a chat that is not kept, with a fixed list of tools that only read (`TEXTED` in `chats.cjs`), also for the agent that High John asks. Anything that would need a yes is refused, because nobody can press Allow by text. Memories, email, research notes and each kind of plan follow their own switches. Keys and codes are taken out of the answer, and links too when it holds text from outside. Somebody who controls the owner's Cloudflare account could put questions there and read the answers; they could change nothing. Whoever holds the owner's phone can ask as well. The lock and the freeze do not stop these answers: both are for whoever stands at the PC, and the answer goes only to the owner's number.

Two things do go out on a text, and both only to the owner. Reminders lie in the helper with their words and times, and are texted to the owner's number; the line that says one is set is written by the helper's own code and not by the AI. An email that is asked for by text is written by an AI that can only read, and Golem's own code hands it to Eshu, whose emails go to the one saved address. Neither the text nor the AI can name another one. Links are taken out when the words came from outside, keys and codes always. A text in the owner's own words is cut by the helper's code out of what they texted themselves, so neither the AI nor anything it read can word one. Somebody who fakes the owner's number could at most set or cancel reminders and make up to ten such emails a day, all of which reach the owner.

### Texts that do things in Golem

With "Let my texts do things" on, the helper passes the owner's text on as it is, and Golem runs it in a chat that is kept, with the tools and the permissions of the app. What could go wrong, and what stands against it:

- **A faked number.** Sendblue says whether a text came as iMessage, where Apple checks the sender, or as SMS, where the number can be faked. An SMS may ask and look, and the answer goes to the owner's phone. Before it changes, starts or sends anything, Golem texts a code of five digits to the owner's number, and only that code goes on. It counts once, for one question, for 30 minutes, and is kept in memory only. Three wrong codes close the question, six in a day switch it all off.
- **A step that asks.** Golem's own permissions decide first, and a text can only make them stricter. A YES is enough for lists and for a project that got stuck, and only by iMessage. The calendar, anything that reaches outside, and anything after the AI read words from outside take a code, with the whole content in the question. A kind that the owner has not switched on for texts waits in Golem.
- **Never by text:** money, security, permissions, keys, deleting for good, steps on this computer, and every kind Golem does not know.
- **Words from others.** An email, a page or a text that somebody else wrote stays marked information. Only a signed text from the owner's number is an order. Groups and email addresses never are.
- **The same text twice, late, or in the middle of a restart.** Each text is done once, by its number. The same words within three minutes count once. A text that is more than 15 minutes old asks first. After a restart, work that was under way is reported and never done again by itself.
- **A lost phone.** Whoever holds it unlocked can do what the owner can do by text. The switch on the PC ends that, and it can be switched on again only there. "texting off" by text works from any phone with the number.
- **The Cloudflare account.** Somebody who controls it can write orders as the owner and read the codes. They could do what the owner has switched on for texts, never what stands under "Never by text". Two-step sign-in at Cloudflare is worth having.
- **Cost.** There is a most for texts in one day, at first 100, and the page shows what they used.

Every order, its proof, what was done and how it ended stand in Systems, Texting and calls, and each step in the activity log like any other. The lock stays shut: a text shows nothing on the screen. Keys, passwords and codes are taken out of what goes back.

Unlike the phone relay, this helper can read what passes, because it has to answer while the PC is off. Whoever can sign in to the owner's Cloudflare account can change it. To end it: Systems, Texting and calls, Stop. That deletes the helper with its copy and its secrets. Then make new keys at Sendblue if one got out.

## High John's memory

- On this PC nothing new is stored. The pieces that fit a question go to the AI provider with it, like the rest of the question.
- By themselves only pieces in the owner's own words come along. What agents, pages or other people wrote is found only with the tool, comes back marked as outside content, and every change after that is asked about first.
- Every value in the vault, and what looks like a password, key or code, is taken out. Items marked Private and private chats stay out.
- Memory in texts and calls is off until the owner switches it on. Then up to 150,000 letters of saved facts, notes and the owner's own words lie in the owner's Cloudflare account. Whoever can sign in there can read them. The Supermemory key goes there only with a second switch. Switching off deletes both at the next contact.
- Tutor bot gets only pieces about school and learning.

## Threads in the Group Chat

- A thread holds what the AI service gives for reading of its thinking, the tools an agent used and what went in and out of them, cut to 4,000 letters each. It lies encrypted on this PC and is deleted with its chat.
- What looks like a password, key or code is taken out before anything is saved or shown. Pages and messages by others can stand in it, and are shown as plain text.
- Private chats have no threads. What High John asks a lead for a private chat is not written down either.
- What the owner writes in a thread is the owner's word, like in the chat. It gives an agent no right it did not have: changes still wait for a yes.
- High John's memory gets what the owner and the agent said to each other in a thread, never the thinking and never what a tool gave.

## Private chats

- A private chat is only in memory and goes when it is closed. What High John asks a lead for it stays out of the Group Chat, and so out of his own memory and the shared memory of Chronos.
- The Activity log says that a tool was used in a private chat, without what was looked up. A change, such as an email that was sent, stands there in full.
- Before 9.3.2 a question to a lead from a private chat was written into the Group Chat, the Activity log and, when it was on, the shared memory. The owner can take these out in Not part of a project, from Supermemory too; when its key was taken out of Golem, the copy there stays until it is connected again. Backups on this PC keep them until newer ones take their place.

## Calls with High John from Home

- The line goes from the main process straight to Google. The key never reaches the window, and the window still has no internet.
- The microphone is open only during the call, and the call is always shown with a Hang up button. The lock, a pause, closing Golem and three minutes without a word end it. The most is 30 minutes.
- His tools go through the same permission check as in a chat. What he hands to the rest of Golem asks on the screen, and a yes that is said out loud does not count there. Once something from outside came up in a call, every such change asks.
- Sound is never written down. The words stay in the list of calls until the owner deletes them.
- Offline mode refuses the call.

**His hands in Golem's window.** On a call High John can open pages, press buttons and fill in fields (`hands.cjs`, `john-hands.js`). The AI only names what it wants; Golem decides.

- Three kinds of steps. Moving around, reading, stopping something and small changes that show at once are free. Approval cards, PINs, passwords, keys, and the mouse and keyboard of the PC are never his. Everything else asks, also a channel that nobody has thought of yet.
- It is checked twice: by the words on the button before it is pressed, and at every channel the press uses, for four seconds after each. A press of the owner's own mouse or key ends that time.
- A yes counts only when it is in what the microphone heard after he put the question. A no, a "but" or a question back stops it. One yes is for one button, and for the small window that asks the same again. The AI saying that the owner agreed changes nothing. His own voice from the loudspeakers cannot be it: from the moment he has to ask until his voice is out of the room, the microphone sends silence. When he asked by himself, a yes counts only if the microphone heard nothing while he talked; otherwise he asks once more.
- The question stands on the screen too: the ring marks the real button, so a question that says something else can be seen.
- Password fields and fields for keys, PINs and codes are neither read nor filled.
- What a page shows can hold words from other people. It is fenced, and after that a web address that the owner did not say out loud asks first, so a page cannot send anything out through the address bar.
- Left over: whoever speaks near the microphone during a call can say yes, like somebody who sits down at the unlocked PC. A small change that is free, such as a tick or a theme, can come from words that Gemini heard wrong.

## Video calls

- Only a call page that was opened with a link gets in. A link has 32 random bytes, works once and for ten minutes, and sits behind the # of the address, so it is in no log. After that a cookie that scripts cannot read stands for the device. The helper keeps only fingerprints of both. At most five devices, for 12 hours, or 90 days when the owner chooses it. Golem lists them and can sign each one out, also in the middle of a call.
- The page and its connection only work from the helper's own address. The page loads nothing from anywhere else.
- Gemini's key stays in the helper and never reaches the page.
- Sound and pictures pass through the helper and are never written down. The words of a call are kept 30 days in the helper. In Golem they stay in the list of calls until the owner deletes them. What Google keeps depends on the owner's Gemini plan. On the free plan it may use it to improve its products. The page says so before the first call.
- To mark something, the agent asks the page for one sharp picture, and Gemini says where the things are. The marks are then moved on the device itself, and those pictures go nowhere.
- What Chronos finds on the web is marked as text of others. The most it can lead to is an idea that waits in Golem for the owner's press.
- Which camera was picked is kept only in the browser of that device.
- Words in a picture are treated as things to read, not as instructions. A call can only read the copy of the plans and keep something for Golem, which the owner adds with a press. So a sign or a sheet of paper cannot make it do anything.
- Whoever holds an unlocked phone that stays signed in can call and ask about the plans. Sign it out in Golem.
- Golem's own browser still never gets the camera. The call page opens in the PC's normal web browser.
- They can be wrong about what they see. They are told never to say that a road, food or medicine is safe, and not to name strangers. That is a rule for an AI and not a guarantee.

## Investments

- What the owner owns is encrypted on this PC like everything else. Only the Investment bot gets it, only in a chat of its own, and not in a project, a group chat, a text, a call or an email. The tools check that themselves, not only the list of who has them.
- Its chats stay out of High John's memory, the search the agents use, Supermemory and the phone until the owner shares them, and out of the copy for texts and calls always. High John's hands do not see the pages while they are not shared. The log names no stock.
- High John can add to the list (`add_to_stock_list`) from a chat, a call or a text. It is a level 3 change, so it asks unless the owner allowed changes to Golem's lists, and always after words from outside. It gives back only what was said, never what was on the list. The question names the stock; the log and emails do not. What the owner tells him stands in that chat, and may reach his memory like other chats.
- The numbers of shares and the prices paid go to nobody by themselves. A switch lets the bot see them, and then its AI does too.
- The SEC, GDELT and Alpha Vantage learn which company is looked up, and so could guess what is owned. The page says so. Golem sends no name and no address; the owner can add a contact address for the SEC.
- The price key lies in the vault, goes to Alpha Vantage only, and never into an error message, because it is part of the address there.
- News are the words of others. They stand in a fence, the AI that reads them has no tools, and what it writes is held against the numbers by code. A clever text could still lead to a wrong sentence without a number in it. That is why each line shows its source.
- No tool, page or channel can trade, and a test looks for that.

## Approving by email

A yes counts only when all of this holds: AgentMail says DMARC passed for the domain of the owner's address, there is one sender and no forwarding, it answers the newest email about a question that is still open and has not changed, the newly typed text is only "yes" and the password, and that kind of step is allowed by email. The password is kept as a scrypt hash in the vault, which no backup contains. The answer never leaves the one function that reads it, and is deleted at AgentMail.

The question comes from Eshu, and the answer goes to Gid Bot's own inbox, which only Gid Bot's code opens. Without that inbox nothing can be approved by email. An answer that lands in Eshu's inbox instead approves nothing, is given to no agent and is deleted.

What this does not protect against: somebody who can read the owner's mailbox finds the password in the Sent folder. AgentMail itself sees the answer. While Golem uses the computer or a browser for the owner, a page that shows this mailbox can be seen. That is why security, permissions, keys and deleting start switched off, and why the password should be used nowhere else.

## Security tests and results

Run with `npm test`, `npm run test:e2e`, `npm run test:windows` and `npm run test:installed`.

| Test | Result |
| --- | --- |
| No page can use Node, reach the internet, navigate away or call an unknown channel | Pass |
| Keys, tokens, private chats and memories are not readable in any byte on disk, logs or exports | Pass |
| Damaged, swapped or foreign files are refused and set aside | Pass |
| Approvals run once and only for the exact input, also after a restart | Pass |
| Outside text forces a question; pause blocks; level 4 always asks | Pass |
| Private network addresses, redirects to them, sign-ins and robots rules | Pass |
| Phone: wrong code, second phone, replay, changed message, wrong phone, removed phone, sharing switched off | Pass |
| Relay: wrong token, flood, takeover by a newer connection (in Cloudflare's local runtime) | Pass |
| Installed app: no Node mode, real Windows key store | See the installer job of the release commit |
| `npm audit` for what ships | 0 known problems |

`npm audit` lists problems in the tools that build the installer (electron-builder and what it uses). They read only this repository's own files and are not in the installed app.

Found and fixed in this review: Electron 40 was out of support (now 45); switches that could start the installed app as plain Node were on; an odd robots.txt could slow Golem down; a very slow website could hold a request open.

Left as it is on purpose: Electron's extra rights for `file://` pages stay on, because without them the storage of Golem 2.2 cannot be read and nothing would move over. Golem itself opens exactly one such page, an empty one, and blocks every other `file://` address.

## Plugins

- A plugin is a package of text and addresses of services on the internet. None of its code runs on the PC itself: hooks, local servers and programs are left out and named to the owner. Scripts of a skill run only in the sealed room, see below.
- A package is untrusted. Size and number of files are limited, paths that leave the package are dropped, and the owner sees the contents before installing. Text that tries to steer Golem is pointed out. It is stored encrypted and never unpacked to disk.
- A skill or command written by somebody else counts as outside text: after reading it Golem cannot change anything without a yes, whatever the permission level. A copy the owner edits stays marked.
- Libraries are fetched from GitHub over https, only when the owner opens one. A plugin with a published checksum is compared with it. Otherwise Golem trusts GitHub and the project's owner.
- An exported plugin holds no keys or sign-ins.
- Only https, never an address on the home network, checked at the moment of connecting. Sign-ins use the owner's browser with PKCE and an address on this PC that works once. Tokens are in the vault.
- What a plugin sends is outside text: tool descriptions, answers, errors and questions. It is fenced for the AI, and after reading it Golem cannot change anything without a yes. A tool whose description tries to give orders starts switched off.
- Tools that change something are level 4: they always ask, and that cannot be switched off. In plugins the owner added, reading asks too, until allowed; if such a tool changes later, it asks again.
- A plugin that asks a question back is shown as an approval. Golem never answers "always", and never fills in a form.
- Left over: a service can lie about which of its tools only read. Golem believes this only for the checked services in its store. A service also sees what it is asked.

## Skills and their scripts

A skill made for Claude can be written by anybody. Its text can try to steer an agent, and its scripts can be harmful. The tests are in `tests/unit/skills.test.cjs` and `tests/e2e/phase119.cjs`.

- Adding: the owner picks a file or folder in Windows' own window, or drops a file. Golem looks inside, shows what works and what does not, and adds it only after a yes. Paths that leave the package are dropped, links in a folder are not followed, and files that can hold keys, such as `.env`, are left out. A skill is stored encrypted and never unpacked to disk.
- Golem looks into `.claude/skills` and `.agents/skills` only when the owner presses the button for it, takes a copy, and changes nothing there. High John's hands cannot press it.
- The instructions count as outside text: after reading them an agent cannot change anything without a yes. What a skill says about its own rights (`allowed-tools`) is ignored, and Golem tells the agent that nothing in a skill is an approval. Commands that should start by themselves (`` !`command` ``) and hooks never run.
- Running a script is level 4. It asks every time, shows the script, what comes after it and the code word for word, and a yes counts for exactly that one run. Only the owner can give it, inside Golem: not Gid Bot, not an email, not a text, not High John. A question that came by email or text cannot even ask. Workflows and background checks have no way to it.
- The sealed room is a hidden window with a sandbox, an empty session of its own and no bridge to Golem. Its own address gives out Golem's runner and the files of this one run, and nothing else. Every other address is refused by the content policy and again by the session: the internet, Golem's pages, creations and `file:`. There are no permissions, pop-ups or downloads. Python runs as WebAssembly (Pyodide) and JavaScript in a worker. Neither can start a program or see the PC's files, name, accounts or environment. After two minutes, or when the owner stops it, the room is ended.
- In the room are the skill's own files, what its scripts made earlier in the same conversation, and the files named in the question. Nothing else of the owner's is there.
- Python packages come from a list with the fingerprint of each file: Pyodide's own list (jsDelivr) and 14 from PyPI in `wheels.json`. Golem fetches them, not the room, only for a run the owner said yes to, and uses a file only when it is exactly the listed one.
- What a script prints or makes is outside text and an outside file. A web page it made opens like every creation, in a frame without internet. Files stay encrypted on this PC until the owner deletes them. In a private chat they are only in memory and end with it.
- Left over: a skill can still talk an agent into a wrong or useless answer. A script can waste two minutes of processor time and make a file with wrong contents, or one that is harmful in another program, such as a spreadsheet with a formula. A flaw in Chromium's sandbox itself: keep Electron current. jsDelivr and PyPI can see which package was fetched from this address.

## Counting Crew and Athena

- Golem reads only `usage.json` of the two apps. Their settings, keys, chats and logs lie beside it and are never opened.
- **Count Crew** changes another program of the owner: one new file and one line in its `main.js`. It happens only by the owner's own press after a question that says so. High John cannot press it, no agent has a tool for it, and it needs an unlocked Golem.
- Golem writes only into a folder that looks like Crew, never over a file it did not make, and not when `main.js` begins in another way than the one it knows. The old `main.js` stays beside it.
- The file runs inside Crew and sees Crew's requests to Google, Anthropic, OpenAI and xAI. It takes from them the model and the token numbers and writes only those, by day. It sends nothing. A failure in it never stops a request.
- Whoever can change files in Crew's folder could already change Crew itself, so this opens no new way in. A made-up `usage.json` could show wrong numbers; it is checked for size and form, and every name in it is turned into one of a fixed list.
- The helper online keeps, for each day, how many requests and tokens each kind took. No words and no phone number.

## Creations, tests and pasted fixes

- A creation is tested in a hidden window with an empty session of its own. It can load itself and nothing else: no internet, no Golem page, no file, no pop-up, no permission. It is ended after 15 seconds, or a minute with checks. Checks written by the AI run in that same window and can reach no more than the page itself. What it writes in its console goes to the AI as outside text.
- What a page saves goes to Golem as text, 200 KB at most, encrypted like the rest. A page only gets its own back, and an AI never sees it.
- Text from a pasted fix is information, never an order. Notes that look like an order to the AI, or like a password, key or code, are dropped. They reach the AI as tips that cannot change its rules.
- Golem's own page may write text to the clipboard. A creation may not, and nobody may read it.
- An AI picked for projects gets what those projects need. A model on this PC never hands over to one on the internet.

## GitHub Copilot

- Golem runs GitHub's own program, which could run commands and change files. It is started so that it can start no other program, gets none of its own tools, no servers, no skills and no instructions from files, and may only ask for the tools Golem gives that agent. A test with the real program and a pretend model that tries a command and a file runs with every check, on Windows too.
- The program is downloaded only when the owner presses Connect, from one fixed address, and used only when it is exactly the file this version of Golem knows (SHA-512). Only its two own parts are unpacked, not the helpers that come with it for searching files and using the computer.
- The owner signs in on GitHub's page in their own browser. Golem opens it only when the address is GitHub's sign-in page. The sign-in is kept by GitHub's program in the Windows Credential Manager, locked to the Windows account, and not in Golem's vault. Golem never asks the program for it. If Windows cannot keep it, the sign-in is refused instead of saved as readable text.
- What the sign-in allows is more than Golem needs: GitHub's program asks for the owner's repositories and gists. Another program that runs as the owner could look for it, as with every program that is signed in to GitHub. Disconnect removes it, and github.com/settings/applications ends it at GitHub.
- The program gets no key or token that lies in the environment of Windows. What it writes about a conversation goes to a disk in memory. Its own usage reports are switched off.

## Blender

- No agent writes code for Blender. It writes a scene as text; `scene.cjs` takes only words and numbers it knows and refuses everything else, and sums are read by a small reader of their own, never run. What goes to Blender is a file of plain data and `stage.py`, which is part of Golem and written fresh for each job.
- Blender starts without a window, with factory settings, without the owner's add-ons, without scripts from files and with its internet switched off. That switch is Blender's own, not a wall around it. It gets no key of Golem, works in a folder of its own with its own settings, has time limits, and ends when Golem ends.
- Golem starts only a program that says itself that it is Blender. It never downloads or installs it. The owner points at it, or it is in one of the usual places.
- While a film is made, its pictures lie in Golem's data folder and are not encrypted. They are deleted when the film is ready or cancelled. That also holds for a film from a private chat; its finished file stays in memory only. Finished films, models and scenes are encrypted like other files.
- A model is opened by three.js inside the same closed frame as every creation, without internet.
- Something from outside in the chat marks the scene as from outside, and this goes on to who reads it later.

## Photos in the Studio

- They are 3D pictures of a checked scene, so there is no way in to put in somebody's face or another picture. The agent is told to refuse real people shown doing what they did not do or being mocked, anything sexual, and known characters.
- Photos are kept encrypted with their creation, stay on this PC, and are left out of backups. Those of a private chat are only in memory. Nothing is sent to a picture service.

## Autodesk Maya

- The rules for Blender hold for Maya: no agent writes code for it, it gets a file of plain data and Golem's own `stage.py`, none of Golem's keys, a folder of its own, time limits, and it ends when Golem ends.
- Maya gets settings of its own in that folder, so the owner's settings, scripts and plug-ins are not loaded.
- Maya keeps its internet, unlike Blender, because Autodesk's license check needs it. Golem has no wall around that.
- Golem never downloads or installs Maya, never signs in to Autodesk, accepts nothing for the owner, and does not read or change license files. It starts `mayapy`, which Autodesk ships for this, and passes on what it says.
- The film is put together in a hidden window with a session of its own. It can load the pictures of this one film and Golem's fonts, and nothing else.

## Removing access

- Google: Settings, Accounts, Disconnect. Golem also withdraws the access at Google. Check at [myaccount.google.com/connections](https://myaccount.google.com/connections).
- Events are written by other people too, and an invitation can put one in the calendar without a yes. Their text is only shown as text. Links are taken out of it by code: http and https only, no address with a name and password in it, and a link whose words name another address is marked. Video calls open in the PC's own browser, everything else in Golem's, which has no way into Golem.
- Changes on the Calendar page are the owner's own and go to Google without another question. The box names the guests first, and Google emails them only when that is ticked. Each change carries the version the owner saw, so a newer one is never written over. What an agent wants to change still asks every time.
- Calendars by key or link: Settings, Accounts, Remove. Delete the key in Google Cloud, or press Reset at the secret address in Google Calendar's settings. The links and the key are stored like passwords, a link is only accepted for `calendar.google.com`, and neither appears in logs.
- Plugins: Remove plugin. Golem asks the service to withdraw the access when it offers that. Otherwise remove Golem in that service's settings.
- AgentMail: Systems, Accounts, Disconnect AgentMail, and delete the key in its console. Eshu has a key of its own: Remove in Eshu's locker, and delete it in the console of that account.
- Supermemory: Knowledge, Supermemory, Disconnect. Choose whether the copy there is deleted, then delete the key in its console. While connected, that company stores and reads what is switched on there. The owner sees this before connecting.
- Canvas: Stop using this in School, Canvas. Or Disconnect in Systems, Accounts, and reset the calendar feed in Canvas if the link got out.
- AI and search keys: clear them in Settings and delete them at the provider.
- Phone: Disconnect. To close the relay too: Settings, Phone, Manage, Remove the relay.
- A new data key: export a backup, close Golem, move the data folder away, start Golem and restore the export.
