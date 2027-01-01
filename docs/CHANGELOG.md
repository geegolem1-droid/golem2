# Change log

Versions are numbered by size: a small fix raises the last number, new features the middle one, a huge change the first.

## 9.27.0

New
- Messages page redesigned like Snapchat, in Golem's colors.
- Per-chat time to keep messages, and saving single messages in a chat.
- Contact names from the iPhone (Bluetooth phone book) or a vCard/CSV file.

## 9.26.0

New
- Photos in the conversation with High John, in Systems, Texting and calls: the ones you text him and the ones he sends. Press one to see it larger or to save it.
- Photos that were texted while the PC was off come along at the next start. The helper in your Cloudflare account keeps the ones he sent until this PC has them, 30 days and 40 pictures at most.

Good to know
- They are encrypted files on this PC. "Clear it here" erases them too. No AI sees the photos you send.
- An iPhone's own format (HEIC) cannot be shown, so Golem offers to save it. Videos are not fetched.
- Only photos from after "Set up again" show up. Older ones are gone online.
- The Messages page still has no photos: an iPhone does not hand them over by Bluetooth.

Fixed
- A photo from Wikipedia is asked for in one of its standard sizes, because others can be refused.
- The agents that look in Canvas can only look again. The address filter of 9.25.0 had switched off their own guard, because both used the same place in Golem. 9.25.0 was never published: its tests caught this.
- "The browser settings" opens that page again when you ask High John for it.

Needs "Set up again" in Systems, Texting and calls, because this runs in your Cloudflare account.

## 9.25.0

New
- Image Safety & Filtering settings bring together photo-search SafeSearch, always-on filtering layers, custom image restrictions and restriction attribution.
- The local Browser blocks adult search terms and mature-site domains, with optional custom rules stored on this PC. Blocked attempts return to Home.

Changed
- The X.com tab has been removed. Its saved preference is migrated away, and old X-tab sign-in data is cleared once.
- Clearing custom image restrictions removes only custom words and sites; built-in filters and SafeSearch stay enabled.

## 9.24.0

New
- Tell High John what you bought, in a chat, on a call or by text, and he writes it on your list in Investments: "I bought 2 shares of Apple at 230". The Investment bot can do it too.
- More of a stock you have already is added up, and the price becomes the average. Without both prices it stays empty.
- When several companies fit a name, he asks which one.

Good to know
- It asks for your yes first, unless Golem's own lists may be changed without asking (Systems, Permissions).
- He still does not see what is on your list unless you share it. The log and emails do not name the stock.
- It is only a note. Golem cannot buy or sell.

## 9.23.0

New
- Pictures by text, in Systems, Browser: switch photos and screenshots on or off, take photos from Wikipedia only, block words and websites, and choose the smallest photo, whether error pages are held back, and how many web looks he gets in one day.

Changed
- High John no longer asks Gemini about each picture before he texts it. That was one to four extra questions to the AI for each picture, and a picture was lost when no clear answer came.
- In its place are checks without AI: a safe search, Cloudflare's family filter for websites, a list of explicit words, and a look at the file itself. They are always on, except the one for error pages.

Good to know
- Nobody looks at the picture itself now, so a photo can show the wrong thing, and a bad picture on an ordinary website can get through.
- When the family filter does not answer, no picture goes out and the words still come.

Needs "Set up again" in Systems, Texting and calls, because this runs in your Cloudflare account.

## 9.21.0

New
- High John looks on the web for your texts, also while the PC is off. He searches, opens the page with a browser in your own Cloudflare account, and answers from what it says right now.
- When you ask for a picture, or when seeing it helps, he texts you the top photo or a screenshot of the page. Each picture is looked at first: does it show the right thing, and is it fine for all ages?
- While Golem is open and your texts do things in Golem, they use the same browser.
- A switch for it in Systems, Texting and calls: Look on the web. It is on. The conversation there says when a picture went along.

Good to know
- It costs nothing. He stops at 40 looks and about nine browser minutes a day, before Cloudflare's free ten minutes are used up.
- Search words go to Tavily, or to Wikipedia when Tavily does not answer. If Golem has your Tavily key, the helper uses it too.
- Some websites do not let browsers like this in. Then he answers from the search and says so.
- After he read a web page, he opens only pages from a search or websites that you named, and hands nothing to Golem or your memory in the same answer.

Needs "Set up again" in Systems, Texting and calls, because this runs in your Cloudflare account.

## 9.20.0

New
- Bridge in Investments: you sit South and play with North against East and West. All three are scripts on the PC, so it costs nothing, uses no AI and works offline.
- Point at a call to read what it would tell the others, or press one that was made to read what it means.
- Hint shows what the bots would do with your cards. How to play has the rules in short.
- A game has four deals with Chicago scoring. It is kept when you leave.

Good to know
- The bots bid a simple Standard American, without transfers and without asking for aces. They never look at hidden cards.
- Bridge has no money in it and does not touch your stocks.

## 9.19.0

New
- Skill files made for Claude work in Golem: a `.skill`, `.zip` or `SKILL.md` file, a folder, or the skills of Claude Code on this PC. Golem shows beforehand what works and what does not.
- New tab Skills under Skills and plugins: every skill in one list with a switch, and a page for each with its instructions and files.
- Scripts of a skill run in a sealed room, Python and JavaScript, without internet, without the PC's files and only after a yes each time. The files they make show in the chat.
- Add a file for a skill from the + in the message box.
- Agents know the names of all skills and open the instructions only when one fits. A small offline model is told only about those that suit the question.

Changed
- Large skills are read in parts. A plugin may be up to 20 MB; what is left out is named.
- `$0`, `$ARGUMENTS[0]` and named arguments in a skill are filled in like in Claude.
- Two copies of the same skill no longer lie next to each other.

Good to know
- Programs such as LibreOffice or ffmpeg, shell scripts, hooks, the internet and Claude's own browser are not there for a skill. Golem says so on its page.
- Pyodide 314.0.8 is new in the installer and makes it about 5 MB larger.

## 9.18.0

New
- High John sits at his desk in video calls. His mouth and head move with his real voice while it plays, and stop when he stops or is interrupted. He looks up and nods while you talk.
- 15 actions, each written in a file of its own: he tips his hat, drinks his coffee, checks his pocket watch, writes a note, straightens his papers and more. Which one comes, when and how many is random, never the same one twice in a row.
- He has a place of his own on the call page, so he never covers your camera or a button. "Hide High John" sends him away, and the call remembers it.
- He is drawn on your phone or PC, which adds nothing to the cost of a call. On a slow device, or a PC without a working graphics card, he is drawn less often and coarser, and if that is not enough he goes and the call carries on. With "reduce motion" on, he sits still and only his mouth moves.

Needs "Set up again" in Systems, Texting and calls, because the call page is kept in your Cloudflare account.

## 9.17.0

New
- Notes, under School. Type, and it is saved while you type. Sorted by day, with a class if you like, and a search that also finds words from pictures.
- Pictures in notes: from the webcam with a preview, a screenshot with the part you mark, pasted, dropped or picked. The camera is on only while you look through it.
- Golem reads the writing in a picture when you press, puts the text beside it and marks words it cannot read with [?]. It says first where the picture goes. In offline mode the bigger model does it on the PC.
- Private notes, earlier versions, and 30 days to put back a deleted note or picture.
- High John, Apollo and the schoolwork agents find your notes when you ask, never the private ones.

Changed
- An exported backup with more than 150 MB of files keeps as many as fit, the newest first, and says how many stayed out. Before, it left out all of them.

Removed
- The Classroom and all of its code. The first start of this version erases for good what belonged to it: the lessons, the Classroom chats, the test scores of lessons, the choice of Teacher, and the copies of Classroom talk in the Group Chat, on this PC and in Supermemory. Everything else in the Group Chat stays, and so do the other chats, instructions and memories of the agents.

## 9.16.0

New
- The assistant is called Athena again. It answers to "Athena", and "Anansi" still works. Golem puts Athena 3.1.0 in place of Anansi by itself: the same keys, settings, memory, lessons, chats, schedules and scripts, one shortcut, one entry in Start with Windows.
- The same job for many things: Athena does the first one itself, writes a script from exactly that, and the script does the rest without AI. It looks at every one, stops when one is different, and does that one by hand.
- A card in Athena's big view shows how far a script is, with Stop, Go on, Undo, Show the script and Save script.
- Saved scripts run by their name, or on a schedule such as every Friday, and take only what is new. Athena's settings list them with their steps, to run, change or delete.
- Athena renames, moves and copies files directly, never over another file, and takes it back on "undo". Deleting shows every file on one card first.

Changed
- The shortcut changes its name only after the new Athena has started. A shortcut of another Athena stays beside it as "Athena (old)".
- The big view can also be opened while a script is clicking, so Stop is always in reach.

## 9.15.0

New
- Investments, under Tools: write down the stocks and funds you own, with the number of shares and what you paid if you like. Each has a page of its own with its numbers, the top stories, what it told the SEC, and research by the Investment bot: what is good, what is risky, what to watch.
- The Investment bot, a new agent on Apollo's team, with a planet on Home. Ask it about your stocks or any other company that is traded in the US.
- Ideas: other companies to look into. A script goes through the yearly reports of all companies on the New York Stock Exchange and Nasdaq with the same rules for each, and the bot explains the few that are left, with why, the main risks and what it rests on. "Not for me" keeps one away for good.
- Every number has its source and its day, every story its outlet, day and link. What was not found says so. A line of the AI with a number that no source has, a promise or an order to buy or sell is left out.
- Company reports from the SEC and news through the GDELT Project need no key. Closing prices need a free key of Alpha Vantage.
- News on your stocks, a check that looks by itself on weekdays without AI. It is off until you switch it on.

Private
- Your list stays on this PC. Only the Investment bot knows it, in its own chat, until you share it with the other agents. How many shares you have is a switch of its own. Texts, calls and emails never use it.
- Golem cannot buy or sell, and does not sign in to a broker or a bank.

## 9.14.1

Fixed
- A video in Golem's Browser can fill the whole screen, with the button of the player and with F. Golem refused every request of a website, this one too. Escape, F or the button bring the window back the way it was, also a maximized one.
- Locking, freezing, another tab or menu, a closed tab and a question of Golem end full screen by themselves, so nothing of Golem stays hidden behind a video.

New
- For four seconds Golem says which website fills the screen and that Esc brings you back, as Chrome does. Websites still get no camera, microphone, place or notices.

## 9.14.0

New
- Photos in the Studio, next to video, 3D model and game: one large, sharp picture from Blender, in six shapes and three sizes up to 4K. The agent sees a small test picture first and puts right what is wrong.
- Another shape or size with two presses, without asking an AI. Save as PNG or JPG. Photos are in the chat and in Creations, with their older versions.
- A photo goes before a film that is being made. The film steps aside and carries on afterwards.
- A photo that needs more memory than is free is made one size smaller, and Golem says so.

Changed
- Upright and square films and pictures are framed as wide ones are. Before, the camera stood too close.
- The stripe on a helmet lies on the helmet.

## 9.13.1

New
- Usage starts with one total of all AI use: Golem, texts and video calls, Crew and Anansi, for today, 7 days and 30 days, with who sent the requests and which AI answered.
- Crew (the app that calls itself Poseidon) can be counted. "Count Crew" puts one small file and one line into Crew's own folder, on the owner's press only, and "Stop counting" takes them out again. Crew then writes numbers into `usage.json` beside its settings: requests, tokens, AI and model for each day.
- A part that keeps no count is named in the total. No number is estimated.

Fixed
- What the online helper asks Gemini for texts, video calls, marks in the picture and look-ups was in no count. The helper (version 11) counts it now, and it stands under Gemini for Golem, also for the limits. It needs "Set up again" once.
- The spoken samples of Tutor bot's voices were not counted.
- Golem still read Anansi's count from the old Athena folder, so it stood still since Anansi moved. It reads the new one, and names the models Anansi uses now.

## 9.13.0

New
- The Round Table shows every agent that is active: in chats, projects and jobs, on a voice call in Golem, in a lesson, or reading Canvas, each with what it is doing and for how long. Everybody, below, has the page each one had open last.
- Press an active agent and its browser opens on the page it reads. While you watch, it reads on in there. When you close it, the agent goes on without it.
- Agents can look in on each other with `look_at_browsers`, also when asked by text.

Changed
- The Canvas screens moved from School, Canvas to the Round Table.
- Up to five browsers of agents are open at once, and one closes when its answer is there or nothing happened in it for three minutes. A browser opened by a press closes when you look away.
- A voice call that is still running when Golem locks or its window loads again is ended and kept in the list of calls.
- Pictures are only made while somebody watches.
- Working out a scene for Maya takes half the time.

Safety
- What an agent opens for a private chat shows to the owner only, and is forgotten when it closes. Canvas pages show only to agents who may open Canvas themselves. While Golem is locked nothing of this leaves the main part, and nothing is kept on disk.

## 9.12.0

New
- Autodesk Maya as a second program for videos, on the same Studio page. The Animation Agent writes the same scene for both.
- Golem asks which program makes a video, in the chat and on the Studio page: once per video, only when both can be used, and not when the owner named one or keeps one for always. When nobody can press a button, as in an email, it takes the one from the last time.
- Try Maya: finds Maya 2022 or newer, starts it without its window, draws a test and makes a two second clip. What Maya says when it fails is shown as it is.
- A finished video can be made again in the other program, and saved as a Maya project (.zip).
- Films from Maya's pictures are put together by Golem itself: words, glow and H.264, in a window nobody sees and without internet.

Not in Maya
- 3D models and games stay with Blender. Arnold is not used, because it puts a watermark on what it draws this way without a licence of its own.

## 9.11.0

New
- Texts do real things. While Golem is open, a text from the owner's phone runs in Golem itself, word for word, in a chat called "By text", with the same agents, tools and rules as in the app. No copy is asked.
- See what is running, message any agent by name ("Titan: how far are you?"), add to lists and the calendar, start, stop and go on with projects and research, and run a check. A project texts when it is finished or stuck.
- What asks in Golem asks by text: YES for lists, a code for what reaches further. A plain SMS needs a code before it does anything, because its number can be faked.
- Systems, Texting and calls has the switch, what may be allowed by text, the most texts in one day with what they used, and a list of everything that came from the phone.
- When Golem is closed, High John says so and offers to keep the text for up to twelve hours. He never passes off his copy as Golem.

Changed
- Locking Golem no longer stops work that came by text. Nothing of it shows on the locked screen.
- The helper online is version 10. Press Set up again once.

Safety
- Never by text: spending money, security, permissions, keys and passwords, deleting for good, and steps on this computer. Six wrong codes in a day, or the text "texting off", switch it all off, and only the PC can switch it on again.
- Every text is done once, also when it comes twice, late, or while Golem restarts.

## 9.10.0

New
- Everything an agent makes is linked where it was asked for: in the chat, in the project, under each finished task, in the Group Chat and its threads, and at the Round Table. Creations, notes, research, email drafts, planner tasks, events, tools, update requests, and what a connected app gives a web address for.
- Creations moved from the Chats menu to the Agents menu and holds all of it, newest first, with search, filters by kind, agent and project, and the way back to the chat. What was made before this version is in it too, as far as Golem had written down where it is.
- "Paste a fix from Claude" and "Notes for later projects" moved into the three dots of that page.

Safety
- The list holds pointers, not copies. What was made in a private chat is never written into it, and a deleted thing is marked as deleted everywhere.
## 9.9.2

Fixed
- When an agent's change to a page could not be saved, Golem gave up at once and passed on "The fix did not fit" in place of the real errors. Now it asks again with the reason, then for the whole page, and the real errors always go along.
- Line numbers in error messages of a page were 12 too high, so agents looked at the wrong line. They are right now, and the line itself is shown with them.
- Broken code goes to CodeBot. Before, it went to whoever made it, also to agents that cannot change anything.
- A page that is made again or typed into an answer becomes the next version, not one more copy that has to be repaired too.
- An agent that only says it repaired something is tested anyway. When a test fails, that stands at the start of its result, before the agent's own words.
- Half a page, cut off in the middle, is never saved.
- Offline: agents can read a whole page before they change it, and have room to write a whole one. The Animation Agent knows how to make a flat game and leaves Blender out of it.

Changed
- A project goes on while Golem is locked. Steps that need your yes still wait for you. The Round Table, your own chats, the computer and browsers stop as before.
- Without checks from an AI, which is always so offline, Golem presses every button and the usual keys, and looks whether a game moves.
- A page, an app or a flat game is one task and one file in a plan.

Good to know
- Making something offline uses more memory and takes longer than before. A small model on the PC still makes simpler games than one online.

## 9.9.1

Changed
- High John and all agents answer with only the important parts. The answer to the question is in italics, and what the owner has to do next is in bold. This goes for private chats, group chats, threads, projects, the Round Table and the agent beside the Browser, online and offline. Work that was asked for stays complete.
- The rule stands in one place, `src/main/ai/style.cjs`. The owner's own instructions come after it, so they win.
- The small offline models put signs on names and dates, so Golem sets the italics and the bold in their answers itself. It leaves code, long texts and small talk alone, and does nothing when the owner's instructions speak of italics or bold.
- Sorting tabs and Gid Bot follow it too: names of tab groups are in quotes now, not in bold.

Fixed
- Italics and bold also show when one is inside the other, over several lines, beside code and links, and in the results under Productivity. While an answer is still coming in, no loose stars show.
- Answers by text, by email and on a call have no stars in them, whatever the AI writes.

## 9.9.0

New
- Under To, Cc and Bcc, Golem finds people by a name that is spelled wrong or the way it sounds, by nicknames and by parts of the address. It shows the full name, the address and the account. The account you write from decides who comes first. It never picks for you, and it marks names that are nearly the same.
- The names come from your own email (only who it is from and to), Google Contacts, the directory of a school or company when that allows it, files from Google Contacts or Outlook, and people you add. New page: Systems, People and addresses.
- Passwords in the Browser, separate for each account, behind the PIN. They come over with Chrome's own export or by hand. A key beside the address fills in a sign-in after your press, on the exact website only.
- Your addresses, your email addresses and things you typed before can be filled into forms from the same key.
- Bookmarks with a star and a bar, search engine, home page, start pages, languages, zoom and text size, for each account of the Browser. They can come over from a Chrome profile, each with a tick of its own. New page: Systems, Autofill.

Changed
- Golem's code and updates moved to the GitHub account geegolem1-droid.
- The tests on GitHub also fit the smaller machines that a private repository gets.

Fixed
- Tasks, planner entries, things to remember, settings and chat messages are saved before Golem says that it is done. Before, a sudden end in the next moment could lose the newest one.
- On a slow PC the list of chats could stay empty for a moment right after the start.
- Updating Anansi, or going back to an older one, could stop with an error when Windows still held its files for a moment. Golem now waits.

Good to know
- Golem does not save a password by itself when you type one on a website. Press the key and Add one.
- Passwords and people are not in backups, and nobody gets them from Golem: no agent, AI, script, text or call.
- Google's directory of a school needs a yes from the school. Google asks for a permission of its own for contacts and one for the directory. Both only read.

## 9.8.0

New
- Threads in the Group Chat: below a message is a line that opens beside the chat what the agent thinks, which tools it uses, what came back, whom it asks, and its result, live and afterwards.
- Write to an agent in its thread. It reads that before its next step, or answers there when it is done.
- "Think longer in group chats" lets light Gemini models think first, so there is something to read. It is on, uses no extra requests, and can be switched off in the menu of a thread.
- Tab groups in the Browser: an agent sorts the tabs when you ask, with Undo; a switch groups them by account; by hand with a right click and by dragging. Groups fold, have a name and a color, and come back with the tabs.

Fixed
- The panel beside the chat is emptied when Golem locks.

## 9.7.0

New
- High John knows how all of Golem works, down to its code: where something is, what a page, setting, agent or check does, how the parts work together, which file does what, and what came with which version. He looks it up before he answers, and says so when Golem's map has no answer.
- He also knows how Golem is right now: the version, what is switched off, what is not connected, and what did not work in the last seven days.
- This works in his chat, on a call from Home, by text, and on video calls. Texts and video calls use a copy without anything of yours in it, so they work while the PC is off, and he says from when the copy is. How Golem works in Systems, Texting and calls switches the copy off.
- Chronos knows the same, in his chat and on video calls.
- Texts in the owner's own words: text High John "at 7 PM text me: grab your stick" and he texts exactly those words then, once or every day, every weekday or every week. He texts back the words and the time first. The helper cuts them out of the owner's own text, so the AI rewords nothing.
- A Video call button for Chronos: at the top of his chat, in his menu on Home, and under Agents. It asks whether to call on this computer or on your phone.
- A new app icon, from the owner's own picture: a gold G on black with a gold and silver frame. It is on the window, the taskbar, the tray, the installer, notifications and the phone page.

Changed
- When something is missing for a video call with Chronos, the button says what and offers the one step that fixes it. A helper online from before Golem 6.7 does not know Chronos, and High John answered instead; now Golem says to set it up again.
- A small menu at the right edge of the window no longer reaches past it.



## 9.6.0

New
- A Drive tab: pick Docs, Sheets, Slides or all files. Lists with search inside files, Recent, My Drive, Shared with me, Starred and the Bin, as lines or as pictures, for every connected Google account. Without internet the last list stays.
- Google Docs open in Golem and can be edited there: words, headings, lists, links, tables. It saves while you type, only the letters that changed, so what others write at the same time stays.
- Google Sheets with typing, sums, paste, undo, ticks, looks, lines, columns and pages.
- Google Slides with the words, the speaker notes, new slides, their order, and Present on the whole screen.
- New files and folders, files from the PC into Drive, rename, star, move, copy, save as Word, Excel, PowerPoint or PDF, and the bin with Undo. Golem never deletes a file for good.
- Permissions one at a time: looking first, editing at the first press on Edit, and the one for other files only when it is needed.
- The whole look of the tab stands in one file, `drive.css`, so that it can be given another one.

Fixed
- A new version of a creation, or a 3D model in the Studio, could stay blank when the PC was busy. It now loads once more by itself.
## 9.5.0

New
- The Email page is new. The list looks and works like the one in Gmail: conversations with everybody in them, labels in their colors, files, ticks for many at once, "Show older" as far back as the mailbox goes, and search with Gmail's own words.
- Every press changes the real mailbox: archive, delete, spam, not spam, move, labels, star, important, read, unread. Each one can be undone. Delete puts the email in Trash, and nothing is ever deleted for good.
- Snooze, until a time you pick. Golem brings the email back to the inbox.
- Emails show as they were designed, with fonts, tables and pictures. No script runs. Pictures from the internet wait for your press, for one email, one sender or always.
- A press on the sender shows who it really is: the address, whether Google could confirm it, what you had from them before, with Block, Unsubscribe and a rule for their emails.
- Writing in a window with bold, lists, colors, links, emoji and files up to 25 MB, suggestions for addresses, Bcc, your Gmail signature, quoted text, and drafts that save themselves, in Gmail too when you want. After Send there are 5 seconds to take it back.
- Word, Excel and PowerPoint files and tables (CSV) open inside Golem.
- Email settings: labels, rules that Gmail runs itself, the away reply, Gmail's keyboard shortcuts, pictures and Undo send.
- Print an email, see the original, save one as a file.

Changed
- An email that you wrote yourself goes out with one press on Send, like in Gmail, and can be taken back for some seconds. What Golem or an agent wrote is still shown to you first, every time.
- What you do in Gmail on another device now also shows in Golem, deleted emails too.

Fixed
- Delete, spam and move did not reach Gmail.

## 9.4.0

New
- Canvas, under School: the Apollo agents read your Canvas from its real pages, each in a browser of its own, without an access token. You sign in once, by hand, on your school's own page in Golem's Browser. Golem never sees, asks for or keeps the password. A sign-in to Canvas that you already have in Golem's Browser counts, and with a saved calendar link it is enough to open Canvas in the Browser tab.
- Apollo reads your classes, Assignment bot the assignments and when they open, GradeBot due times, marks and what is turned in, Calendar bot the announcements, and RubricChaser instructions, rubrics and files. Progress report bot looks once more before work is due. All of it feeds School, the calendar, rubrics and the turned-in check. No AI is used for it.
- The page shows what every agent has open, live, and what was found in each class. Classes can be left out.
- The seven Apollo agents can look something up in Canvas while you chat, with `look_in_canvas`: a class page, modules, an announcement, a file. At the Round Table such a browser is private.
- The page of an assignment shows your teacher's comments and the files that belong to it.
- When a school hides the Grades page of a class, the agents look at the page of each assignment instead.
- Everything in Golem that used the Canvas calendar link or access token now takes its due dates from the Canvas browser: School, the Calendar page, planner, briefings, check-ins, the Canvas and turned-in checks, automations, High John and the agents, also by text and in calls. There is one list that the agents keep up to date, so Canvas is not opened for every question.
- When somebody asks for a due date and the last look is more than half an hour ago, the agents look in Canvas first. An email from Canvas about a due date makes them look too.
- Every due date from Canvas knows when it was read. While Canvas is signed out, School, briefings and High John say from when the dates are, and that they can have changed.
- The link and the token stay saved, but are not used once you signed in to Canvas in Golem. Systems, Accounts, Where due dates come from, switches back and forth. Until that first sign-in they go on as before, and Golem tells you once.
- Menu use, under Systems, How Golem works: how often you opened each tab and each entry of its menu, the most used first, by tab or all together, and what was never opened. Only your own clicks, keys and search results count. It uses no AI, and the numbers stay on this PC.

Safe
- These browsers only read. Golem blocks everything a page tries to send while an agent has it open, also what Canvas itself would send. The one exception are the questions with which Canvas loads its newer pages. Quizzes, submitting, messages, settings and other websites cannot be opened.
- When the school's site or its sign-in says no, a check for humans shows or Canvas slows Golem down, the agents stop and say so. Nothing goes round it.
- Pages that an agent opens count as opened by you in Canvas.

Better
- When a page of Canvas shows another due date than the data behind it, the one it shows counts.
- Due dates that also come in through a Canvas calendar at Google are not listed twice any more once the browser reads Canvas.

## 9.3.3

Fixed
- Offline mode: easy questions get a right answer. The model on this PC answered "What is 2 + 2?" with "It is true for every number." or only with "Got it", most likely because a list of dates, a note about the internet and an algebra tool came with every small question. They now come only when they help.
- Golem works sums out itself, exactly, and gives the result to the model with the question: plus, minus, times, divided by, brackets, powers, square roots and percentages, in digits or in words, and "and times 2?" after a sum. When the model still says something else, the exact result stands in the answer.
- An answer that only says "Got it" to a question is asked once more.

## 9.3.2

Fixed
- A question that High John passed to Apollo or Titan from a private chat was written, with the answer, into "Not part of a project" in the Group Chat. From there High John could find it again, and it went to Supermemory when the shared memory of Chronos was on. It is written down nowhere now.
- The Activity log no longer shows what was looked up in a private chat, only that a tool was used. Changes, such as an email that was sent, still stand there in full.

New
- "Look through them" in Not part of a project shows the old questions, and you choose which ones go. They are taken out of the Group Chat, the Activity log, High John's look-ups and Supermemory.
- A chat you delete goes from Supermemory also when the shared memory was switched off meanwhile.

## 9.3.1

New
- Online or Offline has a button of its own at the top, beside Active. One press switches, and another press while it switches stops that. A note under it says what is going on, and when it does not work, why, with the step that fixes it.
- Under each new answer: the model, and whether it ran on this PC or over the internet.
- Systems, Voice: "Test the microphone" shows the microphone in use, how loud it is, and the exact error when it does not open.

Fixed
- Every microphone problem used to show the same sentence about Windows' settings. Golem now reads the error and Windows' own switches, and only names a cause it can see.
- When the microphone does not start, Golem tries again, then without the clean-up of the sound, then another microphone. A no from Windows or from Golem's own lock is not asked again.
- With Windows' speech (the way offline mode listens), a microphone that GolemControl.exe cannot open is opened by Golem's window, and Windows works out the words from that recording. It stays in memory and on this PC.
- Offline mode uses a model that is on this PC even when none was chosen. Starting Ollama is measured by the clock, and ends early when Ollama closes itself.
- A failed switch used to jump to another page with a message that went away. The welcome page went on asking for a provider while offline mode was on.

## 9.3.0

New
- Messages, right under Email: the owner's iPhone messages, over Bluetooth, the way a car gets them. By person and by group, with search, a count of new ones, and names of one's own. No Apple password, no Microsoft account and no internet.
- An answer to one person, or a text to a new number, is sent by the iPhone after the owner's own press. Golem says when the iPhone refused one, and when it cannot tell whether one went out. It never sends the same one again by itself.
- Golem guides the pairing: it finds the iPhone, sees whether both halves of Bluetooth are paired, says one tap at a time, and notices when it is done.
- What an iPhone does not give over Bluetooth is said on the page: photos, older history, what was sent from the iPhone itself, and writing into groups.

Safety
- No AI gets the messages: not in chats, memory, search, automations or notices. High John can open the page for the owner on a call, and is told nothing of what stands on it. Backups leave them out. A test holds all of this.
- `GolemPhone.exe` is a program of its own beside GolemControl.exe. It has no internet, writes no file, and knows a fixed list of commands. Its log has no names, numbers or words.

## 9.2.0

New
- Offline mode: one switch, and everything in Golem that needs an AI asks a model on this PC in place of Gemini and the others. That covers chats, agents, projects, the Round Table, the Crew, the Classroom and work in the background. It is in the button with Active at the top and in Systems, Offline mode, and it takes the place of "Local-only mode".
- The model is downloaded from inside Golem after a press on a button that says how big it is. The download can be stopped and carries on where it was. Ollama, the free program that runs it, comes from its own site.
- Two models, chosen by trying eight set-ups with Golem's own chat on a Windows machine without a graphics card: LFM3 1.7B for every day, Qwen3.5 4B for bigger jobs and pictures while there is memory for it.
- Requests to a model on this PC are about a sixth to a tenth as long as before, with only the tools that fit the question. The long ones of before did not work with a model on this PC at all.
- Small slips of a small model are put right: a title where an id belongs, 4:30 PM in place of 16:30, the wrong one of two lists. When more than one task fits, nothing is guessed.
- The page lists what works without internet, what shows saved copies, and what needs internet. Email that was already loaded can be searched without internet.
- When the internet drops and a model is there, Golem offers to switch, and offers to go back when it returns.
- GitHub Copilot, under Systems, Connections: the agents of the Development team can write code with it, on the owner's own plan. Connect downloads GitHub's program, opens GitHub's sign-in in the usual browser, and says in plain words when the plan is not on yet and where to switch it on. The page shows the credits of the month and who uses it.
- It is off for every agent until the owner switches it on, for an agent or for one Development project. When the credits are gone, Golem's own AI carries on and says so.
- Copilot has only the tools Golem gives that agent. It cannot run commands or open files by itself, and offline mode switches it off.

Changed
- Models that Ollama runs on its makers' computers are never used in offline mode, though they share its address on this PC.
- One request at a time goes to the model on this PC, and yours go first. A seat at the Round Table gets 40 minutes without news before the job stops, not eight.
- An error from Ollama now says why. When the memory is too small it says so.

## 9.1.1

New
- Files in an email open inside Golem: pictures, PDFs, videos, sound and text, one after the other with the arrows. Save is beside each one. A program never opens.
- A file, folder, Google Doc, Sheet or Slides shared from Google Drive opens inside Golem too, and videos play there while they load. It needs the "Read files" tick for your Google account, and Golem asks for it on the spot. When something is in the way, Golem says what: not allowed yet, the Drive switch in your Google project, or not shared with you, with a ready answer that asks for it.
- Links in emails can be pressed. Links that only the designed version of an email has are listed below it, and one whose words name another address says where it really goes.

Fixed
- Reply goes to the address the sender asked for. For a Drive invitation that is the person, not Google's mailbox that nobody reads.
- The way to the Google Drive switch in Systems, Accounts opened the page for Calendar.

## 9.1.0

New
- Studio, under Tools: videos, 3D models and games by the Animation Agent. The newest film is on the screen at the top, what is being made fills a strip of film, and everything finished hangs below.
- The Animation Agent describes a whole scene: people who run, throw and celebrate, cars, trees, cities, letters, water, real falling, camera shots, light, weather and words. Golem checks it and names every mistake, so the agent can put it right before Blender starts.
- After building a scene the agent sees test pictures and what can be seen in them, and improves the scene, two rounds at most.
- Films are made in the background, one after the other, and carry on after a pause, a restart or a power cut. The news comes to the chat where the film was asked for. A project waits for its film.
- Two new kinds of creation, Video and 3D model, with versions, a preview, the scene as text, and Save as MP4, GLB or a Blender file.
- A 3D kit for games. A game's page has one line for it, and Golem puts the kit and the models inside, so it works without internet, also as a saved file.

Changed
- The simple Blender part of 8.3.0 is replaced. Its videos did not finish: with Blender 5 they stopped with an error, and with Blender 4 the file had another name than expected. The Animation Agent, its place in the galaxy, and a Blender that was already connected stay.

## 9.0.1

New
- Menu sounds, of machined metal: a tick when the mouse comes onto a menu button, a click, a menu that opens or closes, a switch that goes on or off, something that worked, and a mistake. Systems, Menu sounds has a volume and an off switch. They are on at first, at half volume.
- One sound at a time, so moving over many buttons does not rattle. They play over the song without stopping it.
- They are silent while somebody talks to Golem or Anansi, while Golem reads aloud, on calls, and while Golem is locked, frozen or put away.

## 9.0.0

New
- Round Table, under Agents: jobs that need both teams. Give the job to Chronos there or in his chat. He writes the prompt and chooses two to eight seats, and Gid Bot checks the job, starts it and watches it. Up to three agents work at the same time.
- Each agent at the table has a browser of its own. It runs hidden on this PC, costs nothing, has no sign-in of the owner, and is empty again after its part. It opens public pages, follows links and reads. It never types, signs in, sends a form or downloads, and it stops at checks for humans.
- The page shows everybody's screen live. Agents can look at each other's open pages and results too, with `look_at_table`. A page marked private shows its owner only.
- What one agent found goes only to the seats that need it. When it holds something from mail, calendar, Canvas, files, memory or plugins, an agent whose locker is closed for that area does not get it.
- A job has a limit of 15, 30 or 60 AI requests, 30 at the start. Each seat keeps one request in reserve, so there is a result even when the limit is near. A free AI plan that says "too fast" makes the seat wait and go on.
- Stop ends everybody at once and closes their browsers. Continue does only what is still open. A seat where nothing moves for eight minutes stops the job.
- A plan that was written after reading something from outside, such as a web page or an email, waits for the owner's yes.

## 8.3.0

New
- Adds an optional Blender connection in Systems and an Animation Agent in Development.
- Creates bounded primitive-based 3D scenes with editable .blend projects, PNG previews, and optional MP4 and GLB exports for game assets.
- Blender remains a separate installation; Golem does not bundle it or execute arbitrary user-provided scripts.


## 8.2.0

New
- A list of songs in place of one: Systems, Songs. Many at once, a whole folder, or dropped on the page. Title and artist come from the MP3. Each can be moved, renamed and removed, and the same file is never in there twice.
- Each unlock brings the next song in the list. Any other song or the same one are choices.
- At the top: pause, the name, and the next song. The name opens the list with the volume and what comes when a song ends: loop it, play the next, or stop. The music keys of the keyboard work too.

Changed
- The song from 8.1.0 is the first in the list, with its settings.
- Songs are left out of exported backups. Many of them would have made Golem leave out all files.
- A song that cannot be played is passed over.

## 8.1.0

New
- Reminders by text: "remind me to charge my GoPro at 7 PM". High John texts back the day and time, and the reminder comes as a text at that time, also while the PC is off. They can repeat, and are listed, changed and cancelled by text or in Systems, Texting and calls. The helper online keeps them and works the time out on the owner's own clock, also when the clocks change. The line that says one is set comes from the helper's own code, not from the AI. When Sendblue gives no answer, the helper asks it whether it has the text before it tries once more.
- Emails by text: "email me my homework list". Golem writes it, and Eshu sends it to the owner's own saved address and to nobody else. High John texts whether it went out.
- A Calendar page: every event of every connected calendar by month, week or list, each event with its details and links, and adding, changing and removing by hand. Calendars that can only be read say so.
- Your song: pick an MP3, M4A, WAV or OGG in Systems, Look. It starts with the asteroids after unlocking and plays while Golem is open. A note at the top pauses it. Volume, start by itself, and again or once are settings. The file stays on the PC, encrypted.

Changed
- The galaxy has depth from every side: each planet circles at an angle of its own, the two suns circle on a tilted plane, and what is nearer lies on top.

Needs Set up again in Systems, Texting and calls (helper version 8), for reminders and emails by text.

## 8.0.0

New
- Anansi comes with Golem. Golem puts Anansi 3.0.0 in place by itself when an older or a changed one is on the PC, once it is not busy: it copies its settings first, checks every file, starts it, and brings the old one back if the new one does not start. On a PC without Anansi it is installed only from its page.
- The Anansi page: version, update, go back, remove, and a switch for keeping it up to date.
- Golem and Anansi are connected on this PC. The Anansi button starts it, or opens a conversation when it is running. The page opens Anansi's own settings and shows what it is doing.
- On a call from Home only one of them answers: Anansi needs its name, and High John does not listen while Anansi is spoken to or talks.
- Anansi gets the guide to Golem and a note about each finished project. While Golem is locked, frozen or closed, it keeps the project notes closed.

Anansi 3.0.0
- Conversations: opened by the button, the shortcut, Golem or "let's talk". Each sentence without the name is judged first, by its sound, the screen and what was said before, and talk meant for others goes no further.
- While another app or a call in Golem uses the microphone, it answers only to its name.
- Practise its name: five times "Anansi" set how sure Windows has to be with your voice.
- What it remembers is read out only after an OK on the screen when somebody asks out loud.

Changed
- The code of Anansi is in this repository, in `anansi`, and goes through the same tests on Windows before a release.
- Requests to ChatGPT may not touch how Anansi is packed, and any change to Anansi needs a second yes.
- Going back to an older Golem on GitHub takes the Anansi of that version along.

## 7.0.0

New
- On the voice call from Home, High John gets around Golem: he opens anything by name, scrolls, searches, presses and fills in, only inside Golem's window. He looks up how things work in the user guide. A ring shows what he touches, and the mouse and keyboard stay with the owner.
- Before anything that sends, deletes, publishes, installs, pays or changes an account he asks out loud. Golem checks the owner's own words. Approval cards, PINs, passwords, keys and codes are never his. While he puts such a question the microphone sends silence, so his own voice from the loudspeakers cannot be the yes.
- Video calls: "highlight this" moves the mark; "also", "and can you", "in addition" and the like add one. The owner's own words decide, not the agent. Two things with the same name get a number.
- Video calls: a small voice detector runs in the page. A noise no longer stops the agent. Words that are meant for it do, and "stop", "wait" and its name stop it at once, also in the middle of a sentence.

Changed
- Marks follow by corners, by the look of the thing and by its colors at once, look a little ahead, and go back to the shape they started with. Only a lost mark is looked up again.
- Going to another menu ends the browser session: its pages close, with their sound. Opening the Browser again brings the tabs back in their order, with the one that was in front. The others load when they are clicked. Back, the place on the page and what was typed into ordinary forms come back too.
- The tabs are there after Golem was closed as well, also when it was ended in the Task Manager. Then without Back and without typed words.
- A page with unsaved work stays, without sound, until you are back. A sign-in stays for ten minutes, so that its code can be read in Email.
- A download that has started goes on.
- Calls has its own button in the main menu, right under Tools. It was the last line of the list under Chats.

Fixed
- A tab that closes itself, as some sign-ins do, is gone. Before, it stayed as an empty tab.
- Two saves in the same thousandth of a second: the later one counts.
- Knowledge, High John's memory: a change draws the page once, not twice, and the number of private items is right while texting is set up.

Needs Set up again in Systems, Texting and calls (helper version 7).

## 6.7.0

New
- Home: drag to turn and tilt the galaxy, scroll to come closer, drag with the right button or Shift to move it. Buttons, arrow keys, + and - do the same, 0 goes back. Suns, planets and spaceships glide. The galaxy is smaller and calmer, so it sits farther back.
- Golem opens on Home. An older choice of start page gives way once; a new choice stays.
- Anansi is in the main menu above Systems: click starts it, right-click or Shift+F10 opens its settings page.
- Ctrl+L locks from anywhere in Golem, also from a website. The address field moved to Alt+D.
- Ctrl+Shift+L freezes Golem: menus and scrolling work, nothing else, until the PIN. Calls inside Golem end. Closed while frozen, it opens locked. Texts to High John are still answered, because they come from the owner's own phone and can only look.
- A text to High John that needs Golem gets "Give me a moment." and then the answer as a second text. High John on the PC looks, with the right agent. It only reads. Golem has to be open, locked or frozen is fine. If it is not, he says so, and the question waits twelve hours. Switch: Look things up in Golem (on). Email in those answers (off). Memories follow Memory in texts and calls.
- Tutor bot speaks as an African American man in his fifties, with the voice Algenib. The voice from before is replaced once; pick another one in Systems, Texting and calls.
- On a video call High John, Tutor bot and Chronos mark things with an arrow, a highlight or a ring, up to six at once. Each mark follows its thing. "Take the arrow off the mug" takes one away, Clear marks takes all.
- Video calls with Chronos, to brainstorm how to do something. He can look things up on the web, mark things, read your projects and research notes when you share them (off), and keep an idea that Golem offers as a research note.
- Switch camera on the call page: every camera of the computer, such as a GoPro through GoPro's own Webcam app. The choice is remembered, and the usual camera steps in when it is unplugged.
- Sharper pictures for Gemini, a switch on the call page (off).
- Knowledge, High John's memory shows what is on calls right now: the helper, his memory and Supermemory, as the helper itself reports it.

Changed
- High John knows that he has a memory, whether Supermemory is connected, and what is switched off, in chats, by text and on calls. Before, nothing told him, so he said no.
- On a call from Home he knows the same, and look_back there says whether Supermemory was searched. If his memory is closed in his locker, it stays closed on that call.
- When Supermemory does not answer, he says so. Before, that looked like an empty memory.
- The token count on a call stands beside Mute from the first second. A press shows what went in and what came out.
- Golem says plainly, on the Call page and once in the inbox, when the helper online is from an older Golem. The call page says it too from now on.
- The helper online is version 6: press Set up again once.

Fixed
- Highlighting on video calls. An agent could talk about a mark without making one, or say it cannot; now the helper makes it from the owner's words. Gemini waits for the mark before it says "done", and the page reports whether it is really there.
- A thing that the camera lost is looked for again, up to four times. Before, its mark was gone for good after twelve seconds.
- A slow answer about where a thing is no longer loses the mark, and a second model is asked when the first is busy.
- Systems, Texting and calls shows when marking last worked, or what went wrong.

## 6.6.1

Fixed
- The lock screen comes first when Golem locks, at once and without loading the window again. Before, a problem while locking could leave Golem locked with the old page still showing, and then every button and web page was refused.
- When the window finds out that Golem is locked and shows no lock screen, it shows it.
- When Golem locks by itself or with Windows, the open page ends too. A call with High John ends, the microphone and the camera are let go, and the galaxy does not move on behind the lock screen.
- Something that cannot be stopped no longer keeps the rest from stopping. It is written in the activity log.

## 6.6.0

New
- Home: a pixel galaxy with every agent. It shows real activity: answers, project tasks, steps that wait for a yes, background checks and Eshu's emails. One full turn takes an hour.
- A spaceship with a line while an agent uses a connection. It stays long enough to be seen and leaves when the connection ends.
- The words on Home are pixel letters drawn dot by dot, so they stay sharp in every window size and at every zoom of Windows. They follow the text size.
- A live call with High John by clicking him. The main process holds the line to Gemini Live, so there is no stop in between and no helper to set up. It shows in the notch, with its length, Mute and Hang up.
- On a call he can read the plans, see what the agents do, look back in the memory, suggest something to remember, and hand anything else to Golem. Changes ask on the screen as always.
- The words and the tokens of these calls are in the list of calls.

Changed
- Golem opens on Home, unless another start page was chosen.
- The list of its own code that Chronos can read is a little shorter for each file, so that it still fits.

## 6.5.1

New
- A small lock in the browser, left of the tabs. Click it, and it opens and turns gold: Golem does not lock by itself while the Browser page is open. Click it again to close it. It stays as it was left, also after a restart.

How it counts
- On any other page Golem locks as usual, also with the lock open. The time starts when you leave the browser. It starts too when Golem is minimised or put away.
- Locking by hand works everywhere, and Golem still locks when Windows locks.

## 6.5.0

New
- A notch at the top edge of the window, like a Dynamic Island. It is put away completely while nobody talks. It comes out a little while the owner talks, while Golem works out an answer, and while Golem or an agent talks. It shows who is talking, moves with the voice, and goes back in by itself.
- A call from the Calls page lives in the notch: its length, its tokens and End call.
- The home screen shows the day beside the ball: the time, the one thing that comes first, the rest of today, what is due after that, and which agents are at work.
- A ring of silver and gold rocks around the ball.
- After half a minute without the mouse the home screen shows only the ball, GOLEM and the message box. Moving the mouse brings the rest back, typing does not.
- Gold as an accent colour, and the one Golem starts with. Who had picked another colour keeps it.

Changed
- Unlocking: the lock screen stays in sight until three big asteroids hit it. They knock the lock, the title, the PIN box and the button out of the window, and Golem shows behind them while the shower goes on. It still takes about two seconds, and everything can be pressed from the start. See it shows the same.
- Black, silver and gold in the whole window. The sections and the list next to them are one pane, and the home screen has the sky itself behind it.
- Seven sections instead of ten: Chats, School, Email, Agents, Browser, Tools and Systems. Every page is still there. Call is under Chats, Develop and Productivity are under Agents, Knowledge, Automations, Anansi and URC are under Tools. Briefing, Recruiting, Research and Computer have a place in a menu again.
- Systems opens one group at a time in its menu.
- The message box is one line with a gold G. It grows with what is written in it.
- A moon is gold instead of orange when its assignment is due within a day.
- "Hey Golem" shows with a red light in the bar at the top while it listens, not at the bottom of the window.
- The number of tokens of a chat is in the note over its name in the list, and at the top of the chat.

Fixed
- When Golem locks, the microphone and the voice stop at once.
- "Productivity" did not fit its place at the far left.
- The glow around the big planet had a hard edge.

## 6.4.7

New
- Tutor bot checks algebra exactly, on calls and in Golem: steps, answers, equations, inequalities and two equations with two letters. Code works it out, not the AI's guess.
- On the call page, Tutor bot can start right away with math or with French.
- A two-second asteroid shower after unlocking Golem with the PIN, with its own switch and a See it button in Systems.

Changed
- Tutor bot says when he worked something out himself and may be wrong. Before, he sounded equally sure about everything.
- In language practice he helps with two or three words when the owner is stuck, and names the new words worth keeping at the end.
- The version goes from 5.18.0 to 6.4.7, the number the owner chose for the last update of the plan.

## 5.18.0

New
- When Chronos offers a project that needs code, the owner chooses who writes it: CodeBot, or ChatGPT.
- With ChatGPT, CodeBot writes the complete prompt. The owner copies it, pastes the answer back, and the project waits until then.
- Pasted code is tested before it is used: Reviewer opens it in the closed-off test window, then Gid Bot asks for a yes. Code that does not work comes with a text that says what is wrong, ready to copy.
- Research notes under Productivity: start a topic with Chronos, who opens beside the page in the browser, and keep answers with Save to notes. Each note has its sources.
- Chronos can offer to research something together in the Group Chat.
- The agents can look at the research notes.

Changed
- CodeBot writes the code of projects. Before, it only looked after changes to Golem itself.
- Chronos writes the starting prompt that Titan gets word for word.

## 5.17.0

New
- GradeBot sits beside the page in the Browser tab. Press Ask, then GradeBot, then Grade this, and it checks the work that is open there against the rubric, line by line.
- Golem guesses which assignment the page belongs to, from the Canvas address, a linked Google Doc or the title. The owner can pick another one.
- For a Google Doc it takes the document as plain text, the way File, Download does, with the sign-in of that tab. When that is not allowed it takes a picture of what shows.
- A rubric on a page can be selected and kept with one button.

## 5.16.0

New
- Every open assignment has How far are you? with five steps, on its page under School.
- Targets: how far an assignment should be by when. Golem suggests days, spread out until it is due, and asks at each one. It stays silent when the work is already there, in quiet times and once the work is turned in.
- A Google Doc can be linked to an assignment. Golem reads how long it is, without AI, and compares it with the length the teacher asks for.
- A switch per assignment lets GradeBot check that document by itself right before it is due. It is off until the owner switches it on.
- A Finished button next to Turned in and Not yet, in Golem, in the notification and on the phone.
- The agents can look at progress and note it, for example after "I'm half done with my essay".

Changed
- The turned-in check now says more about work that is missing: not finished yet, which parts of the rubric are not there, finished but not turned in, or ready to turn in. Before, it only said that it was not turned in.
- These messages carry the name of the agent they are from, in the emails from Eshu too.
- A new assignment opens its own page.

## 5.15.0

New
- RubricChaser keeps the rubric and the instructions of every assignment on this PC as soon as the teacher posts it in Canvas, without AI. It tells the owner when a rubric changes later.
- Every assignment has a page of its own under School: the rubric, what the teacher asks for, and Check my work.
- GradeBot checks text, a file (Word, PDF, text) or up to four photos against the rubric, line by line: Meets, Not yet or Cannot tell, with a reason, the words it looked at and one hint. It never names a grade or points.
- Lengths such as 500 to 700 words are counted by code.
- A rubric that is only on paper can be pasted as lines or as a table.
- The agents can read the rubric with Look at a rubric.

Changed
- GradeBot and RubricChaser know how to work with kept rubrics. Before, they only had general instructions.

## 5.14.0

New
- High John remembers everything Golem picks up: saved memories, facts waiting for review, chats with every agent, projects, group chats, Classroom lessons, Knowledge, school and lists, calls and texts. Each question gets at most four short pieces that fit, only in the owner's own words. With Look back he searches all of it.
- Knowledge has a tab High John's memory: a switch and a count for each kind, a switch for private items (off), and a field to try it.
- Memory in texts and calls, off until the owner switches it on. High John looks things up there too, and Tutor bot finds classes, lessons and what was hard before. It works without Supermemory; with it, a second switch lets the helper ask there.
- A fact told to High John or Tutor bot by text or on a call waits for the same review as one from a chat.
- Supermemory can learn from texts and calls too. Off until switched on.

Changed
- The helper online is version 4. Press Set up again, with a Cloudflare token, to use memory in texts and calls.

## 5.13.0

New
- The Researcher answers in the Browser tab's side chat, with the open page as context. Chronos and Apollo are there too. The page is read only when you press Send, only the open tab, and Use this page switches it off.
- High John can point on a video call: he puts a ring with a label around a thing in the camera picture, and the ring follows it. Finding the thing takes one question to Gemini. Following it happens on your own device.
- Your calls: the Call page lists every voice and video call with its length, its tokens and what was said. A press opens it, and each one can be deleted.
- A live token counter during a video call and during a voice call in Golem.
- Tutor bot has a calm male voice, Schedar. Systems, Texting and calls has all 16 male voices of Gemini, each with a sample in English and French.

Changed
- The helper online is version 3. Press Set up again, with a Cloudflare token, to get the ring, the voice and the counter on a call.
- During a voice call a bar shows who you talk to, the time, the tokens and End call.

Fixed
- The End call button of a voice call was never on the screen.

## 5.12.0

New
- Each team and each of the staff has its own loading animation: a checklist that ticks itself for Productivity, blocks of code that stack up for Development, a gold ring for High John, a clock for Chronos, a hopping envelope for Eshu and a radar for Gid Bot. They show in chats, projects, the team page, the Group Chat, Missions, the Classroom and update requests.

Changed
- With Reduce motion on, the loading animations stand still as a finished picture. Before, they only ran very fast.

## 5.11.0

New
- Two departments with a lead each. Apollo leads Productivity: Assignment bot, Calendar bot, GradeBot, RubricChaser, Progress report bot and Tutor bot. Titan, who is new, leads Development: Researcher, Writer, Planner, Operator, Reviewer and CodeBot. Chronos, Eshu and Gid Bot are the staff.
- A project belongs to one lead, who plans it with the own team. High John picks the lead when he starts one, a project offered by Chronos goes to Titan, and under New project the owner chooses.
- High John can ask Apollo or Titan something and answers with what they say. The lead only looks things up for it. The question and the answer are in the Group Chat.
- High John can search the group chats of every project, on this PC.
- The team page shows every agent again, by team. The side menus of Productivity and Develop and the lockers do too.

Changed
- Study coach is now Tutor bot, with its lockers and lessons. Apollo keeps everything from the Orchestrator. The old names still work after an @ and in an email to Eshu.
- Projects from before keep Apollo as their lead and may still use everybody.
- Update requests go through Titan.

Fixed
- When Golem was ended at the moment Windows still held a data file, the newest change could be lost. It was saved next to the old file, and Golem now takes it from there.

## 5.10.0

New
- Video calls with High John or Tutor bot. They hear the owner, get one picture a second from the camera, and answer out loud, through Gemini Live. The call runs in the same helper as the texts, so it works while the PC is off.
- A private call page, opened with a link that works once and for ten minutes. Golem opens it in the PC's web browser, shows a code for the phone, or High John sends it when asked by text. A device can stay signed in for 90 days, and Golem can sign it out at any time.
- The page shows in red when the camera is on. Mute, camera off, turn camera, and Look closely for one sharp picture. Leaving the page ends the call.
- Tutor bot reads a problem back before it helps, goes one step at a time, does not hand over graded work, and practices languages out loud.
- The call goes on when the phone changes its connection, and when Google ends a connection after ten minutes.
- 30 minutes a call and two hours a day at most. Golem shows the minutes and what they would cost on Google's paid plan.
- Video calls can be set up without Sendblue.

Changed
- Systems, Texting is now Systems, Texting and calls. Whoever set up texting in 5.9 presses Set up again once to get the calls.
- What the owner asked High John to save now says "You asked High John".

## 5.9.0

New
- Text High John, and get an answer while the PC is off. The answers come from a small helper in the owner's own free Cloudflare account, through the owner's Sendblue number and Gemini key. It is set up in Systems, Texting.
- Only the owner's own phone gets an answer. The helper checks that each text really came from Sendblue, and answers each one once.
- Golem gives the helper a copy of the schoolwork, the calendar and the tasks. Each of the three has a switch. Grades, email, notes, files and memories never go there.
- What the owner wants saved by text waits until Golem is open, and is offered in the inbox with a button.
- "Text me ..." works in the chat. It goes only to the owner's own phone, 20 a day at most.
- The conversation can be read in Golem. Stopping deletes the helper and its copy.

## 5.8.0

New
- Eshu is the one sender. Every email from Golem to the owner comes from Eshu's inbox, with the name of the agent in the subject and in the first line. Golem sets the name itself, so no agent can write as another one.
- Eshu's inbox can be in an AgentMail account of its own, with its own key. The key is entered in Eshu's locker, checked, and kept in the vault. That account does not show up in Email and no other agent can open it. Which inbox is Eshu's is a setting.
- Eshu emails what the owner would act on: work that is due, missing or not turned in, questions that need a yes, and finished projects. Grades, new assignments and calendar changes are off at first. Each kind has a switch.
- Such an email waits a few minutes. What was seen or answered in Golem by then is not sent, several things come as one email, nothing goes out during sleep, and there are at most 8 a day.
- "Send a test" in Eshu's locker, from any agent. "Send a test from GradeBot" works in the chat too.
- Agents can hand Eshu a short message for the owner when the owner asks for one. It goes only to the owner's own address, 10 a day at most. When text from outside played a part, it says so and its links are taken out.

Changed
- The inboxes of Chronos and Gid Bot only receive. Their answers come from Eshu.
- Without an inbox of its own, Gid Bot's questions still come by email, and they are answered in Golem.
- An answer with a password that lands in Eshu's inbox is not read by any agent and is deleted.
- Golem no longer reminds the owner of inboxes that were never switched on.

## 5.7.0

New
- Turned-in check. In the evening, 90 minutes before the quiet hours, and one hour before work is due, Golem reads Canvas again and says what is not turned in. It also catches work that was ticked off but never handed in. It never hands anything in.
- When Canvas does not answer, Golem tries again for ten minutes and then says that it could not look. It never calls that "not turned in".
- Without an access token it asks "Did you turn in this?", with Turned in and Not yet, in the inbox, on School and on the phone.
- School shows for each assignment whether it is turned in, graded, excused, on paper or still open, and who says so.
- A log of every assignment: what was known, since when and from whom.
- The end of the Canvas token is known or guessed, and Golem says so four days before. A token can be added or replaced while the calendar link stays. When a token has ended, due dates still come from the link.
- School offers to start Golem with Windows, because the check only works while Golem runs.

Changed
- New assignments and grades come at the next good moment instead of with the next briefing.
- Work due before school ends may interrupt school time. Sleep is never interrupted.
- A weekly training time stood in the program itself. It is now a setting on the PC. Golem carries it over from the owner's calendar, or asks to add it once.

Fixed
- Work that a teacher marked missing with a zero counted as done.
- Work with the same title every week could show the date and state of another week.
- When Canvas refused one class, its assignments disappeared from the list until the next look.
- Going from the calendar link to a token announced every due date as changed.

## 5.6.0

New
- The browser is a section of Golem's own window, laid out like Chrome: tabs with the picture of the website, back, forward, reload, one field for addresses and searches, and the keys Ctrl+T, Ctrl+W, Ctrl+L, Ctrl+R and Ctrl+Tab. The menu on the left tucks itself away while it is open.
- Browser accounts, in Systems, Browser and next to the address bar. Each one has its own sign-ins. Add, rename, sign out, remove. With an email address, Google's sign-in page fills it in. The first account keeps the sign-ins of 5.5.
- When Google refuses a sign-in inside Golem, a button opens the same page in the usual browser. Golem does not pretend to be another browser.
- A page that cannot be opened says why. Before, it stayed white.

Changed
- Apollo sits next to the page and opens with a button. The session history has a page of its own.
- While a menu or question of Golem lies over a web page, a still picture of the page is shown. Messages go to the top bar.
- The lock hides web pages and turns their sound off.

Fixed
- The browser window of 5.5.1 could not talk to Golem, because only the main window may. Its address bar, tabs and Apollo did nothing.

## 5.5.1

Apollo productivity team, voice-call and local camera-preview view, isolated in-app browser and session history, approximate chat token and app/agent time tracking, and an Anansi launcher with a shared Supermemory navigation/tool guide. Calendar/Canvas monitoring, proactive scheduling, and remote camera transmission are not part of this release.

## 5.0.0

New
- Lockers: one for each agent, opened with its name in the Group Chat. On or off, how far it may go in each area, single tools, its AI, extra instructions, silent, memory. A locker can only take away from Golem's own permissions. Only the window can change one, every change is in the activity log and can be undone.
- Chronos, an agent that knows the projects and the code of Golem. It says what is possible and shows a "Start project" button. Only the owner's press starts a project.
- Shared memory of Chronos and Gid Bot in Supermemory, off at first. A script sends the Group Chat in batches, without keys, passwords and sign-in codes. Golem stops at 2 dollars of the free monthly credit.
- Eshu, the messenger, made of scripts and fixed texts. It says when a project is done and passes messages on.
- Gid Bot, the watchman, made of fixed code. It follows each project, reads the real test results, sends failed work back twice at most, and asks the owner for every yes a project needs, in the Group Chat and by email.
- Approving by email with a password. Only a salted hash is kept, in the vault. The answer is deleted from Gid Bot's inbox for good.
- A switch that lets Gid Bot approve alone, off at first. It covers six kinds of changes to the owner's own lists, which are tried and undone on a copy first.
- Inboxes for Gid Bot, Eshu and Chronos at AgentMail. They write only to the owner's own address and are off at first.
- A briefing for Anansi after each project. Anansi has no way in yet, so it is saved as a note and shown as not delivered.
- Undo buttons in the activity log.

Changed
- A project is done only when the tests of what it made passed. Before, a failed test did not stop it.
- Email with Gid Bot is not listed, opened, searched or kept by Golem, also not the copy in the owner's Sent folder.
- Questions of a project stay open for 24 hours, or what the owner sets.

Fixed
- The Group Chat could stop a little above the newest message and then no longer follow new ones.

## 4.13.0

New
- Group Chat, on the left rail: one chat for each project with every message between the agents, the owner and outside agents such as Hermes. The code writes it when it happens, so it costs no AI call. One fixed color per agent, with the names always shown.
- Writing to any agent in it by name or @name. A chat before a project becomes the chat of that project.
- Finished and cancelled projects are saved there, can be read, searched, deleted and followed up in a new chat.
- A project can be cancelled.
- Contains everything of 4.12.0, which was not published by itself.

Fixed
- A prompt to Hermes that was stopped while it was still being handed over went on running in Hermes.

## 4.12.0

New
- CodeBot's memory card: seven starter lessons, lessons CodeBot learns after a failed try, and the owner's own. They go into its planning, every prompt and every fix prompt, and into Supermemory with the code map. A learned lesson that would loosen a check, names a web address or repeats another one is not taken. A lesson the owner removed does not come back.
- URC, the Update Request Center, on the left rail.
- After a failed try CodeBot reads the failing lines of the tests and the change, and writes the likely cause into the fix prompt.

Fixed
- The prompt said never to change a test, also when the request itself makes an old test wrong. ChatGPT then hid what was asked for. The prompt now names the exact value that may change.
- Fix prompts listed tests that had passed at the second try, and notes of the test machine.
- A syntax error or a missing import in the window was found only by the tests on Windows. A quick test finds it now.
- A new branch without a commit could count as a failed try.
- A test of the whole app that failed after its window had closed showed a wrong error.

Changed
- CodeBot sees what the tests of the whole app are called, and reads up to five of them before it writes a prompt.
- The Publish menu on GitHub starts with "Publish main as it is".

## 4.11.0

New
- Update Requests, a tab under Email: a request becomes a prompt for ChatGPT, which changes the code on a branch of a separate private copy (ChatGPT-Workspace). Golem watches that one branch every two minutes while a request is open, judges it with fixed rules, shows the test result, the changed lines and a summary, and asks for a fix twice before it asks the owner.
- CodeBot, a built-in agent. It writes the prompts from the code at one exact commit, keeps a map of the code, and never writes app code. In a chat, "Write down an update request" does the first step; nothing is emailed from there until the owner presses Send.
- Emails of the prompts through AgentMail, to one address, after one permission. Each prompt goes out once, also after a crash.
- Approve starts the merge of one exact commit. Red points need a second yes.
- "Update done" when the new version can be installed, a reminder after a day without code.
- Supermemory: the code map and one note for each change, with their own switch.
- GitHub: the job "Publish". It publishes one approved change, goes back to an older version, or publishes main as it is.

Fixed
- Phone: a tap could be lost while the PC was away, because the page was drawn again under the finger.

Changed
- A commit message can no longer publish anything. `[release]` has no meaning any more.
- The tests on Windows and the installer moved into one shared job, so what is published goes through the same tests as every change.
- For update requests the GitHub key also needs ChatGPT-Workspace, and "Actions" set to read and write. Updates alone work as before.
- An own agent called CodeBot is now called "CodeBot (yours)".

## 4.10.0

New
- Golem checks the pages it makes against what you asked for. The AI writes up to ten checks, Golem runs them in the hidden window, fixes what fails and shows the list under "What Golem checked". A fix that makes it worse is taken back. It also tries a phone width, and finds dates taken in UTC, alert boxes, fields without a label and rows of buttons with the same name.
- Pages keep what you type into them, up to 200 KB each. "Clear what is saved in it" is under the three dots.
- Seven lessons for agents that write code, such as CodeBot: sort by the entered date, today without UTC, honest tests, the plan and the code agree, only say what is there, labels for repeated buttons, and code goes into a creation. They are in the Classroom and can be changed or deleted.
- A new habit, "Build small apps". The habits about testing, checking and saving were sharpened.
- "Fix with Claude" is also under every creation card in a chat.
- Usage: every key has its own card with where the requests came from (the chat, each agent, projects, Research, Classroom and more), use per model, and its limit. OpenRouter and Groq name the limit themselves, and so does Google when it says no. AgentMail and Supermemory are counted too.
- Usage: Athena (Nana), read from the count it keeps on this PC.
- Answers of projects and creations say which AI and which habit they were written with.

Fixed
- In a project, the answer of an agent did not show the card of what it made, the test, or a note about a limit.
- A page that the AI typed into its answer instead of saving it was never tested. Now it becomes a creation and is tested like one.
- For a request with the word "test" in it, the habit about testing went along instead of the one about building.
- One empty answer from the strong model sent the next two minutes of work to a lighter one. It now gets a second try, and so does a project task that fails for a passing reason.
- Names of creations that do not exist are taken out of answers.
- Phone: a new note that was not sent to the PC yet did not open when you tapped it.

## 4.9.0

New
- Creation boost: projects, and chats that make something, use the strongest free model there is and let it think longer. When its free limit is reached, Golem moves on to the next one, ends with its own AI, and says so. A model that is used up for the day is left alone until midnight Pacific time.
- Pick the AI for all projects, and another one for a single project: Gemini, OpenRouter, Groq, Ollama, Claude, OpenAI, Grok or DeepSeek. The key can be pasted in the same window. A model on this PC never hands over to one on the internet.
- A new page or picture is opened out of sight, one button and a few keys are pressed, and what is wrong is fixed, up to two times. The hidden window has no internet and is ended after 15 seconds. Can be switched off in Systems, AI provider.
- "Fix with Claude" on every creation: copies the code with a ready message, takes Claude's whole answer back, and saves it as the next version. Golem writes up to five notes on what was wrong and gives the ones that fit to later projects and creations. "Notes" on the Creations page shows them and deletes them. Private creations leave no notes.
- Golem's habits: 25 built-in skills for coding, testing, checking facts, research, writing and teamwork. The one that fits a request goes along with it, for Golem and every agent except Hermes. Each update brings the newest ones. They are under Plugins, Installed.
- With Supermemory connected, a copy of each habit is kept there and helps to find the one that fits. It has its own switch.

Changed
- The uploaded Better Agents plugin is switched off once, because the habits include it.

Fixed
- Page headers ran off the side when a plugin had a long description.
- The Copy buttons said "Copied" but put nothing on the clipboard.
- A used up free limit at Gemini was sometimes called missing credit.

## 4.8.0

New
- Pick who the Teacher in the Classroom is: Claude (the default), Gemini, Groq, OpenRouter, ChatGPT, Grok, DeepSeek, Ollama or the same AI as Golem. Each shows what it costs. A key is checked before it is saved. The agent that learns keeps using Golem's own AI, and the Teacher also writes and marks "Prove it".
- Until Claude has a key, Golem's own AI teaches, and the Classroom says so. Every Teacher message shows which AI wrote it.
- Grok, DeepSeek and Groq can also be Golem's own AI, and the Usage tab counts them.

Changed
- When an AI account has no credit left, Golem says that instead of calling it a limit.

## 4.7.0

New
- Classroom, in Modules: a group chat of you, a Teacher and one of your agents. One topic runs a whole lesson: explain, one question, the agent's answer, a strict check, one more try, and a rule that starts with "When". Teacher and agent are separate AI requests without tools, at most 6 for each lesson.
- An agent takes the lessons it understood along to its chats, project tasks and planning. They stay with that agent, can be changed, switched off and deleted, and keep earlier versions. When there are many, the ones that fit the question best are used, within a fixed size.
- A lesson from a chat with text from outside waits for your yes. Nothing that looks like a password, key or code is saved.
- "Prove it" asks the agent ten new questions without the lesson and with it, and shows both scores.
- Lessons and Classroom chats are in backups. Lessons go to Supermemory under "Memory", marked with agent and topic, and are deleted there too.

Changed
- Removing an agent that has lessons asks whether to delete them or give them to another agent.

## 4.6.0

New
- The Chats menu lists every chat in a part that scrolls by itself, with Golem Main, Orchestrator, Projects and Creations always below it.
- Creations: documents, code, web pages and SVG pictures, made with make_creation and change_creation. They open next to the chat with preview, code, versions, copy, download, own changes and "Use this version". Up to 30 versions each, encrypted, part of backups.
- Code of ten lines or more in an answer is kept as a creation too. Code from older chats is brought in once.
- Pages and pictures run in a frame at golem://creation with its own rules: no network, no storage, no Golem, no pop-ups, no microphone. A frame can no longer open the browser either.
- A page that gets stuck in an endless loop does not freeze Golem, and its process is ended when the page is closed.

Changed
- Projects moved from Modules to Chats and shows every project, with who works on it.
- Creations from a private chat live only in memory and go with the chat.

## 4.5.0

New
- Golem decides when to speak with fixed rules: a score, four messages a day, quiet times and good moments. Every decision and its reason is on the page Automations, What it noticed.
- Quiet check-ins on school days, a conflict catcher for 14 days ahead, and a comparison of coach email with the calendar.
- Watches that fire once and end, open loops with Push, Done and Drop, and a list of things already talked through.
- Golem learns from Dismiss, from what you act on, and from the marks in a briefing.
- Optional: the AI helps to sort new email. Off until you switch it on.

Changed
- The briefing has one fixed shape and comes at 6:00 (5:55 on days that start with shooting) unless you chose a time. It looks at the calendar and Canvas again first when the last look is over an hour old.
- New mail, Canvas news and deadlines no longer pop up one by one. Bedtime nudges, reminders you set and sign-in problems still do.
- Quiet hours start at 21:00 and end at 6:00 unless you changed them. The setting moved to Quiet times and alerts.

## 4.4.0

New
- Every project has a conversation. New messages can hand out more work, also after it finished. Older projects get theirs when opened.
- Looping an agent into a direct message, by asking, with a button or with @Name, turns it into a project. New built-in agent: Operator.
- Hermes Agent as a member of the team, over its own API server. Its questions and its requests for permission show up in the chat.
- To, Cc and details in every open email, recipients in the lists, Reply all with the right people for Gmail.

Changed
- A new chat shows only the turning ball with the assignment moons and the message box. Golem starts there unless you chose another page.
- The inbox with all email and all messages from Golem moved from Chats to Email.
- An open email is laid out like Gmail.

## 4.3.0

New
- Liquid glass look for the whole window, with Clear, Frosted and Off in Systems, Look.

Changed
- The brightness of the sky inside a pane is limited, so small grey text keeps a contrast of at least 4.5 to 1.

## 4.2.0

New
- Supermemory as Golem's memory: memories, knowledge and the owner's own chat words are kept there, changes and deletions follow, and chats use the facts it worked out. This PC keeps the full copy.
- A page that shows what it learned, with Forget, and a way to bring everything back on a new PC.

## 4.1.0

New
- AgentMail accounts, connected with an API key: inbox, search, conversations, spam, trash, labels, drafts and sending, next to the Gmail accounts.
- Emails that go out later, for AgentMail inboxes.
- A page to make, rename, switch off and delete AgentMail inboxes and to choose who can write to them.
- Reply to all and forward. Attaching files and saving received files, for Gmail and AgentMail.

Fixed
- Emails that only have an HTML version opened without their text.
- A library that reads web pages and HTML email was updated because of a security notice from 2026-12-22.

## 4.0.0

New
- New layout: Chats, Systems, Modules and Email on the far left, a list next to them, and the starry sky behind it all. Colours and shapes follow Claude.
- Inbox: email from all accounts and Golem's updates in one list. Golem opens on it.
- Agent team: an orchestrator, a researcher, a writer, a planner, a study coach and a reviewer, plus agents of your own. Compose writes to one of them or starts a project.
- Projects shows the tasks the team is working on, what each agent did, and the result.
- Email as its own section: folders, search, star, archive, read and unread, drafts and sending, for all accounts or one.
- Systems: the settings in four groups. Keys and sign-ins has every key and account on one page.
- Usage: Gemini for Golem, Gemini for Crew, Tavily and Steel.

Changed
- School, Grades and Planner were rebuilt for the new window and use the same data.
- Research, Computer and Recruiting are reached with the search bar.

Fixed
- A change could be lost if Golem was killed while Windows held a data file, for example during a virus scan. Golem now tries again at once and also finishes an interrupted save when it opens.

Removed
- The Command Center and every screen from Golem 2. Their data stays encrypted on the PC and in backups.
- The gold accent colour. Golem is clay now; the other four colours stay.

## 3.4.0

Changed
- Plugins are now packages in Claude's own format: skills, commands and connections in one file. The page has Installed and Discover, as in Claude. Everything that was connected before moves over by itself.

New
- Upload a plugin made for Claude (`.zip`, `.plugin`), a skill (`.skill`) or a single `SKILL.md`. Golem shows what is inside, and what will not work, before it installs anything.
- Create a plugin: write it yourself or let Golem write a first version. Save it as a file that follows Claude's format. A chat can make one too, after a yes.
- Plugin libraries on GitHub, with Anthropic's two public ones ready to open. One button installs and one updates.
- Type / in a chat for the skills and commands of your plugins. Golem also opens a fitting skill by itself.
- Google Calendar can also go through a Zapier account, with sign-ins only.

Not included on purpose
- Parts of a plugin that run programs on the PC: hooks, local servers, scripts. Golem names them when it shows the plugin.

## 3.3.2

Fixed
- Google sign-in stopped with "Golem could not see which account this is" when the Calendar or Gmail API was still off in the owner's project. Golem now learns the account from the sign-in itself, then names each switch that is off, links to it and checks again.

## 3.3.1

New
- The Google setup and sign-in windows explain Google's "Access blocked" page: add your address as a test user of your own project.

## 3.3.0

New
- Google calendars without a sign-in, read only: an API key for public calendars, and the secret iCal link for private ones. Both are stored in the vault. Repeating events, moved and cancelled days and time zones are worked out on this PC.

Changed
- When one calendar cannot be read, Golem keeps the events it already had from it instead of dropping them.

## 3.2.0

New
- One search bar at the top (Ctrl+K) for settings, tools, plugins, tabs, chats and pages of Windows' own Settings. A setting opens at the right line. The Search tab and a box inside Settings use the same search. A test compares the list with the settings pages, so nothing goes missing from it.

## 3.1.0

New
- Plugins: Golem connects to other services through MCP, the open standard Claude's connectors use. Over 30 services in the store, a search in the public MCP list, and any remote address of your own. You sign in on the service's own page. Each tool can be allowed, ask every time, or off; tools that change something can never be set to "allowed".
- Google Drive, Docs, Sheets, Slides and Tasks, through Google's own MCP servers.
- Setting up Google takes one page: it makes the project, switches on what is needed and makes the app details. Each account keeps the details it signed in with, so a second account does not break the first.

Changed
- When an AI provider refuses a message because of a plugin's tools, Golem answers without them and says so.

## 3.0.2

New
- Golem updates itself. It downloads a new version in the background, checks it, and shows "Update ready, restart". Nothing is installed before you press Restart, and a backup is made first. Add the update key once in Settings, Updates.

Fixed
- With the side menu hidden, the button that opens it again did nothing: it sat on the part of the window that Windows uses for dragging. A test now checks every button for this, and asks Windows itself.
- When Golem was killed within seconds of its very first start, it could not unlock its data afterwards. It now starts fresh by itself. Older data is never touched by this.

## 3.0.1

Fixed
- Chat with Google Gemini failed with "error 400 ... cannot be empty". Two Recruiting actions offered an empty choice, and Gemini then refuses the whole message. A test now checks every action against Gemini's rules.

## 3.0.0

New
- Window laid out like the Claude desktop app, with your Golem 2 tabs in the sidebar. Light and dark, five accent colours.
- Chat that can use tools, with permission levels, approvals, undo and an activity log.
- Command Center, Knowledge, Research with checked quotes, Computer control, Voice, Automations, Inbox, Recruiting Center, background checks, phone app.
- Gmail, Google Calendar and Canvas through their official ways.
- Everything on disk is encrypted. Keys and sign-ins are in a separate vault locked by Windows.

Changed
- Electron 45 instead of 40, which no longer gets security updates.
- The lock PIN is yours. The one built into 2.2 is gone.
- A new install starts empty, without sample items.

Removed
- Penthouse.
- Golem Actions (free PowerShell scripts) and the old Computer mode, which did not work in 2.2.

### Moving from 2.2

Happens by itself at the first start: copy, locked backup, read back, compare. If anything does not match, 2.2's data is left alone and Golem says so. The API key leaves plain storage at once. Other old copies go only after your yes in Settings, Privacy and lock.

### Data format

Each collection is one encrypted file with a format number. A newer Golem upgrades it step by step when it opens. An older Golem refuses a newer file instead of damaging it. The previous copy of each file is kept next to it.

## Going back

**To an earlier state of your data:** Settings, Backups, pick a backup, Restore. Golem makes a backup of the current state first.

**To Golem 2.2:**
1. In 3.0, leave "Old unencrypted copies" alone. If you already removed them, 2.2 starts empty.
2. Uninstall Golem 3. Your data folder stays.
3. Start Golem 2.2 again (release `Golemtag`). It finds its own old data. Type your Gemini key again.
4. What you added in 3.0 stays in the locked files and is there again when you reinstall 3.0.

**A damaged file:** Golem sets it aside, uses the previous copy, and says so in Settings, About.
