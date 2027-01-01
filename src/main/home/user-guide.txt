# Golem: how to use it

## Install

1. Run `Golem-Setup-4.8.0.exe`. It installs for your Windows account only and never asks for administrator rights.
2. Windows may say "Windows protected your PC", because the installer is not signed (a certificate costs money every year). Compare the file with `SHA256.txt` if you want to be sure, then choose **More info, Run anyway**. A managed school PC can block unsigned apps completely. Only the people who manage it can change that.
3. If Golem 2.2 was on this PC, your data moves over by itself. A locked backup is made first. The old copies stay until you say yes in **Systems, Privacy and lock**.
4. Golem asks a few questions the first time, such as which AI to use.

Golem keeps running by the clock when you close the window, so reminders arrive. Quit it from its icon there, or switch that off in **Systems, General**. It starts with Windows only if you turn that on.

## Updates

Golem looks for a new version when it starts and every 4 hours, and downloads it in the background. Then **Update ready, restart** shows at the top. Press it when it suits you. Golem closes, updates and opens again.

While the repository on GitHub is private, Golem needs a key once. When it is public, it needs none.

1. Open **Systems, Updates** and press **Open the GitHub page**. Sign in as **geegolem1-droid**, the account that Golem's code is in since 9.9. A key from another account does not work.
2. Under **Repository access** choose **Only select repositories** and pick **golem2**.
3. Press **Generate token**, copy it, paste it in Golem and press **Save**.

The key cannot change code. For **Update Requests** it also needs **ChatGPT-Workspace** and, under **Permissions**, **Actions: Read and write**, so that Approve can start the Publish job. The link fills that in. A key you made before can be changed on GitHub with **Edit**; it stays the same key, so there is nothing to paste again. You can remove it in Golem, or delete it on GitHub, at any time.

## Update Requests: change Golem with ChatGPT

1. Open **Email, Update Requests**, type what should change, and press **Send request**. CodeBot reads the code and writes the prompt. This takes a minute or two.
2. Titan emails it to the address you set. The free ChatGPT may not notice an email by itself, so open ChatGPT and tell it to read that email, or press **Copy prompt** and paste it. Golem cannot see whether ChatGPT has started.
3. CodeBot looks for the branch every two minutes. When it stopped changing, the rules and all tests run. If something is wrong, CodeBot sends a fix prompt for the same branch, twice at most. Then it asks you.
4. At **Needs approval**, look at what changed. Points in red need a second yes. **Approve** counts for exactly that commit; when ChatGPT changes something afterwards, you are asked again. **Send back** asks for something different.
5. GitHub tests it once more, merges it and publishes it, in about 20 minutes. **Update done** means that the new version can be installed. Then **Update ready** shows at the top.

**Email to ChatGPT:** choose the inbox that sends, type the one address, and switch on **Send requests by email**. That is your permission for these emails only. ChatGPT has no address of its own, so use an inbox it can read, such as your Gmail. Changing the inbox or the address switches it off again.

**CodeBot's memory card:** lessons from changes that went wrong. They go into every prompt. CodeBot adds one by itself after a failed try, and you can add your own or remove any. A lesson only changes the prompt; the rules and your yes stay as they are.

**Tools, Request Center** is the Update Request Center: every request with the steps that are done and still to come, and the finished ones.

**Not possible here:** changes to the updater, to the jobs on GitHub, to the checks themselves, and new packages.

**Going back:** **Take back an update** on the same page publishes an older version again, from 4.11.0 on. Your data stays.

**Check the connection** shows what is missing. Once, on GitHub: the private copy ChatGPT-Workspace, ChatGPT connected to that copy and not to golem2, and a key named `WORKSHOP_KEY` in golem2 under **Settings, Secrets and variables, Actions**. That key may change ChatGPT-Workspace only (**Contents** and **Workflows**: Read and write).

## The window

The sections sit on the far left. What belongs to the open one is listed next to them.

- **Chats** opens your day on the left, and the turning Golem ball with a moon for every open assignment (gold when it is due within a day). The first line is the one thing that comes first. **Open** shows it, **It is done** ticks it off. Below are the rest of today, what is due after that, and the agents at work. The menu has **Compose**, which writes to an agent or gives a lead a project, then all your chats, **High John**, **Apollo**, **Titan** and **Chronos** to write to, and **Projects**.
- **School** holds Planner, Briefing, School, [Notes](#notes), Canvas, Grades and Recruiting.
- **Email** has one inbox with all your email and every message from Golem and your agents, for all accounts together or one at a time. **Approvals** is there too. See [Email](#email) and [Files and links in emails](#files-and-links-in-emails).
- **Messages** shows the messages of your iPhone. See [Messages from your iPhone](#messages-from-your-iphone).
- **Calendar** shows every event of all your calendars. See [The calendar](#the-calendar).
- **Agents** has everyone, the Round Table, **Creations** with everything your agents made, their lockers, and the two departments: **Productivity** with assignment chats, missions and research notes, and **Development** with the Group Chat, where your agents talk to each other.
- **Browser** opens web pages in tabs. See [The browser](#the-browser).
- **Tools** holds Knowledge, Automations, Research, Investments, Studio, Computer and the updates you ask for.
- **Calls** has your calls with High John and the agents, on Golem and on video, and the list of past ones.
- **Athena**, above Systems, starts Athena with a click. Right-click it for its settings in Golem, or press Shift + F10 while it is selected.
- **Systems**, at the foot, holds the settings in four groups. Press a group to open it.

The search bar finds every page too. **Systems, Look** has the colours, light and dark, **Liquid glass** (Clear, Frosted or Off), the text size and the page Golem opens on.

Leave the mouse alone for half a minute on the first page of **Chats**, and only the ball, GOLEM and the message box stay. Move the mouse to bring the rest back. You can type without waking it.

## The notch

While nobody talks there is nothing at the top edge of the window. The notch comes out a little when you talk to Golem, while Golem works out an answer, and while Golem or an agent talks. Silver bars are your voice, gold bars are theirs, and the red dot means that the microphone is open. The tick is for when you are done, the cross stops it. In a call from **Calls** it also shows how long you have been talking and **End call**. Video calls open in your web browser, so the notch does not show for them.

## Email

What you press here changes the mailbox at Google or AgentMail itself, so your phone shows it too.

- **The list:** tick emails, or point at one, to archive, delete, mark or snooze it. **Undo** shows at the bottom for some seconds; later use the three dots, **Undo the last change**. The rows above the list show only people, school, receipts and so on. **More** on the left has All mail, Spam, Trash and Gmail's tabs, and below it are your labels.
- **Delete** puts an email in Trash. Gmail empties that after 30 days. Golem never deletes an email for good.
- **Snooze** takes an email out of the inbox until the time you pick. Golem brings it back, so Golem has to be open then.
- **Who wrote this?** Press the sender's name. You see the full address, whether Google could confirm that it is really theirs, and your last emails with them. There you can also block them, stop a newsletter, or make a rule.
- **Pictures:** Golem holds back pictures from the internet, because they tell the sender that you opened the email. Press **Show pictures**, or always show them from that sender.
- **Search** understands Gmail's words, such as `from:dana has:attachment older_than:1y`. The sliders in the search box fill them in for you.
- **Write:** press **Compose**. A draft saves itself. After **Send** you have 5 seconds for **Undo**. The time is in **Email settings**. The three dots put the draft into Gmail, or send it later from an AgentMail inbox.
- **Rules and away reply:** in **Email settings**. The first time, Google asks you to allow "Email rules and away reply" for that account.
- **Keys:** switch on **Gmail's keyboard shortcuts** in **Email settings**, then press **?** on the list to see them all.

**Only in Gmail itself:** mute a conversation, report phishing, send later from Gmail, and delete for good. Google does not let other apps do these.

## Names and addresses in emails

Type under **To** the way you say the name. Golem looks for names that are spelled alike or sound alike, for nicknames, and for a last name with a first letter. Each line shows the full name, the address and where Golem knows the person from.

- **You pick.** Golem never puts a person in by itself. When two names are nearly the same, both are marked, so read the address before you press.
- **From your school account,** people of your school come first.
- **An address with a typing mistake:** if you type one that is very close to somebody's you know, Golem asks whether you meant them.

**Systems, People and addresses** shows where the names come from:

1. **Your own email.** This works right away. Golem reads only the names in From, To and Cc.
2. **Google Contacts and the school's directory.** Press **Allow** beside Google Contacts and **Try it** beside School or work directory, and leave the box ticked on Google's page. If **Switch it on at Google** shows, press it: the People API has to be on in your Google Cloud project, the same place as the Gmail API.
3. **A file.** In Google Contacts on the web press **Export**, choose **Google CSV**, then press **From a file** in Golem.
4. **By hand.** Press **Add somebody**.

A school decides whether other apps may see its directory. If it does not allow that, Golem says so and uses the rest. If Google blocks Golem for your school account, its page has a button to ask the school.

Names and addresses stay locked on this PC. No AI sees the list, and it is not in your backups. To take somebody out, try the name on that page, press it, and choose **Do not suggest them**.

## Files and links in emails

- **Files:** press one under the email to open it. Pictures, PDFs, videos, sound, text, and Word, Excel and PowerPoint files show inside Golem. Charts and drawings in an Office file may be left out, and Golem says so. The arrows go to the next file, the arrow down saves it, Esc closes it. Click a picture for its full size. Golem never opens a program; it only saves one after a question.
- **Google Drive:** press the link or the Drive button. Videos play while they load, Google Docs, Sheets and Slides show as pages, and a folder shows what is in it. The globe opens Google's own page in Golem's Browser, the arrow beside it opens it in your usual browser.
- **"Golem may not open Drive files yet":** press **Allow Drive files**, then **Open Google**, and leave the box for Drive ticked. Golem may then see all files in that Google Drive and what others shared with you, and it cannot change, delete or share any of them. Without it, email works as before.
- **"Drive is still switched off in your Google project":** press **Open that page**, press **Enable** at Google, wait a minute, then **Try again**.
- **"This file is not shared with you":** press **Ask them to share it**. The answer is written, and you send it.
- **Links:** they open in Golem's Browser. Right-click one to copy it or open it in your usual browser. A link whose words name another address says where it really goes.

## Google Drive

Press **Drive** on the left, then pick **Docs**, **Sheets**, **Slides** or **All files**. If your Google account is not connected for Drive yet, press **Connect Google Drive**, then **Open Google**, and leave the box there ticked. If you gave Golem Drive for Email before, your files are there at once.

- **Finding:** the search box also finds words inside files. On the left are Recent, My Drive, Shared with me, Starred and the Bin. The two small buttons above a list switch between lines and pictures. With several accounts, press one of them, or **All accounts**.
- **Docs, Sheets and Slides** open in Golem. Press **Edit** to type. Everything saves to Google by itself, and what others write at the same time stays. In Slides, change the words and your notes on the right, and press **Present** for the whole screen.
- **New:** makes a Doc, a Sheet, Slides or a folder, or puts a file from your PC in Drive. You can also drop files on the page, up to 200 MB each.
- **Right-click a file,** or press its three dots: star, rename, move, make a copy, save it on this PC (Word, Excel, PowerPoint or PDF), or move it to the bin. The bin asks first, and you can bring a file back for 30 days. Golem never deletes one for good.
- **Permissions, one at a time:** looking needs one. The first time you press **Edit** or make a file, Golem asks for the second. Renaming, starring, moving, copying or the bin for a file that Golem did not make needs a third. Google has no small one for that, so it covers the whole Drive. You can say **Not now**, or press **Do it on Google's page**.
- **"Docs is still switched off in your Google project"** (or Sheets, or Slides): press **Open that page**, press **Enable** at Google, wait a minute, then **Try again**.
- **A school account** can be blocked by the school. Then press the globe. Google's own page opens in Golem's Browser, and you sign in there.

**Only on Google's own page:** comments, suggested changes, sharing, version history, charts, putting in pictures, and moving things around on a slide. The globe at the top of an open file takes you there.

## Messages from your iPhone

**Messages**, right under Email, shows the texts and iMessages your iPhone gets. Golem reads them straight from the phone over Bluetooth, the way a car does. It needs no Apple password, and nothing passes through the internet.

**Setting it up**

Keep your iPhone beside the PC, unlocked, and press **Connect my iPhone**. Golem tells you each tap, one at a time, and notices when you have done it:

1. If the two were paired only halfway before, it removes the iPhone from this PC and asks you to press **Forget This Device** on the iPhone.
2. On the iPhone, in **Settings, Bluetooth**, you tap this PC and then **Pair**. If both screens show a number, compare them.
3. On the iPhone, behind the **i** beside this PC, you turn on **Show Message Notifications**, which brings the messages, and **Share System Notifications**, which brings the names of group chats. The switches can take some minutes to appear.

Microsoft's Phone Link has to be closed, because only one app at a time gets an iPhone's messages. If it is open, Golem says so and offers to close it. **Pair again** is under the gear.

**What you can do**

- **Read** your messages by person and by group. An iPhone gives about its last day. From then on Golem keeps every new one. The box at the top searches names and words.
- **Answer** one person. Write below the conversation and press Enter, or the arrow. Shift + Enter starts a new line. The pencil writes to somebody new, by phone number or email address. The iPhone sends it, as an iMessage or as a text.
- **Give a name** to a number, under the three dots of a conversation. It counts only in Golem.
- The gear holds the rest: whether Golem tells you about new messages, whether opening one here also marks it as read on the iPhone, and **Copy log** for when something does not work.

**What an iPhone does not give over Bluetooth**

- Photos and other attachments. Golem says that one came, and you look at it on the iPhone.
- What you send from the iPhone itself, and history from before you connected, apart from about the last day.
- Writing into group chats. You can read them here and answer on the iPhone.
- Whether a text came from a group, while Share System Notifications is off. Then it stands under the person who wrote it, and Golem warns you that an answer goes to that person alone.

If Golem is not sure that a message went out, it says so and does not send it again by itself. Look on the iPhone first.

**Who sees them.** Only you. The messages stay on this PC, encrypted. High John and the other agents never get them, also not when they look at the page during a call, and only your own press sends one. Backups leave them out. **Forget everything**, under the gear, deletes them here and stops asking for more.

## The calendar

**Calendar**, right under Messages, shows the events of every calendar you connected, by **Month**, **Week** or as a **List**. Golem remembers which one you used. The arrows go back and ahead, **Today** brings you back, and a press on a day's number lists that day. On the left you switch each calendar on and off. A small lock means that Golem can only read it.

**Click an event** to see all of it: time, place, details, guests and every link in it.

- **Join** opens a video call in your usual browser, because Golem's own browser never gets your camera or microphone.
- Files, the place on a map and every other link open in Golem's browser. The three dots next to a link offer your usual browser, or copy it. Golem only opens web links.
- When a link says one address and goes to another, the event tells you where it really goes.

**Change** and **Remove** are under the event, and **New event** is at the top left. You can also click an empty day, or an empty hour in a week. What you save goes straight to Google Calendar.

- **Events that repeat:** choose **Only this event** or **All events of the series**. All of them can get another time, name, place or text. To move them all to another day, open one in Google.
- **Guests:** they see a change in their own calendar. The box names them before you save, and Google emails them only if you tick it.
- **When somebody else changed the event meanwhile,** Golem does not write over it. It says so, and what you typed stays.

You cannot change calendars that came in by a link or an API key, calendars that are only shared with you to look at, events of somebody else, birthdays from Google, and Canvas. The event says why. If Golem may only look at your Google calendars, press **Allow changes** and tick **Change events** on Google's page.

Without internet you see what Golem saw last. An agent that wants to change your calendar still asks you every time.

## The browser

**Browser**, on the far left, works like Chrome: tabs on top, one field for an address or a search, and the page below. It all stays in Golem's window. The menu on the left tucks itself away; the button with three lines brings it back.

**When you go to another menu,** the browser session ends: every page closes, and so does its sound. Open **Browser** again and your tabs are back, in the same order, with the one you were on in front. The others load when you click them. Back still works, and what you typed into an ordinary form is still there. A page can come back the way it was when you left, so press **Reload** when you want the newest. After Golem itself was closed the tabs come back too, but without Back and without what you typed. A menu, a question, the lock screen or a minimized window does not end the session by itself. After unlocking, Golem opens on its start page, so the session ends then.

**Full screen:** press the full screen button of a video, or F on YouTube. **Esc** brings Golem back the way it was. It also ends by itself when Golem locks, when you open another tab, and when Golem has to ask you something. To keep Golem from locking during a long video, click the small lock left of the tabs first.

Two kinds of page wait without sound instead of closing: one that says it has unsaved work, and for ten minutes a sign-in, so you can get its code from **Email**. **End session and close all tabs**, under the three dots, forgets the tabs.

| Keys | What happens |
| --- | --- |
| Ctrl + T, Ctrl + W | New tab, close tab |
| Alt + D | Go to the address field |
| Ctrl + Tab | Next tab |
| Ctrl + R | Reload |

**X.com tab:** switch it on in **Systems, Browser**, and **X** shows below Browser in the menu. You sign in on X's own page and stay signed in until you press **Sign out** next to the switch. Google may refuse its sign-in there, so use your X user name or email and password. There is no address field and no history: Golem keeps no list of what you open, and no AI reads it. While Golem runs, the tab remembers where you were. It hides nothing from X, your internet provider, or a school or family that manages the PC or its Wi-Fi. Switched off, the tab leaves the menu and closes, and your sign-in waits for the next time.

**Choose the account to sign in with:** open **Systems, Browser**, or press the round button with a letter next to the address field.

1. Press **Add**, type the email address, and sign in on Google's page. Golem never sees your password.
2. Press an account to use it. New tabs then open with it. Tabs that are open keep the account they started with, and show its letter when more than one is in use.
3. **Sign out** clears the sign-ins and cookies of that account in this browser. **Remove** also takes it off the list.

**Tab groups** keep tabs that belong together side by side, under a name and a color.

- **Let an agent do it:** press **Ask** and write "Organize my tabs", or press **Organize my tabs** there. It also works for one change, such as "Put the biology tab in School" or "Rename Sport to Lacrosse". No tab closes, and **Undo** puts everything back.
- **By account:** open **Systems, Browser** and switch on **Group tabs by account**, or use the three dots in the Browser. The tabs of each account then stand together under its name, and new ones join by themselves. This needs no AI. Switch it off and your own groups come back.
- **By hand:** right-click a tab and pick **New group with this tab**, or drag a tab into a group, out of it, or between two others. Drag the name of a group to move all of it.
- **Fold a group** with a click on its name. The tab you have open stays in sight. Another click brings the rest back.
- **Name, color, ungroup:** right-click the name of a group.

To sort your tabs, your AI gets the names and websites of all open tabs and the names of your groups, and only when you ask for it. It gets no full addresses and no text from the pages. In offline mode the model on this PC does it, so nothing leaves your PC; with many tabs that can take a minute. One clear change, such as "Put the biology tab in School", needs no AI when only one tab fits. A small model picks wrong more often, so look at what it did: **Undo** puts it back. The groups come back with your tabs, also after Golem was closed.

**Keep Golem unlocked while you browse:** click the small lock left of the tabs. Open and gold means that Golem does not lock by itself here, for example while you watch a video. Closed means that it locks as usual. Go to another page, or minimise Golem, and it locks after the time you set in **Systems, Privacy and lock**, also with the lock open. **Ctrl + Shift + L** always locks, and so does locking Windows.

Good to know:

- It uses the same engine as Chrome, but it is not the Chrome on your PC. Your Chrome bookmarks, passwords and sign-ins are not in it.
- Google may refuse to sign you in inside another app. Golem then shows **Open it there**, which opens the page in your usual browser. A sign-in made there does not come back to Golem's browser.
- These accounts are only for web pages. The email and calendar accounts are in **Systems, Accounts**.
- **Ask**, next to the address field, opens a chat beside the page. The **Researcher** answers with the open page in view; **Chronos** and **Apollo** are there too, and Apollo starts missions. It reads the page only when you press Send, and only the open tab. When you ask it to sort your tabs, it gets the names and websites of all of them instead of the page. Take the tick off **Use this page** to ask without it. Mark some text first to ask only about that. The three dots hold the session history and **End session and close all tabs**. Golem notes when you used the browser, not which pages you opened.

## Passwords and autofill

Each account of the Browser has its own passwords, bookmarks and settings. Open **Systems, Autofill**. You need a PIN first.

**Bring over passwords from Chrome,** one profile at a time:

1. Open Chrome in that profile. Press the three dots, then **Passwords and autofill**, **Google Password Manager**, **Settings**.
2. Beside **Export passwords** press **Download file**.
3. In Golem press **Passwords** beside the profile, choose the account it goes to, and choose that file.
4. Tick what you want and press **Keep the ticked ones**.
5. Press **Delete the file** when Golem offers it. The file holds your passwords in plain text. Never put it in a chat.

**Bring over the rest:** press **Bookmarks and settings** beside a profile and tick what you want. Nothing comes over without a tick.

**Sign in on a website:** press the key beside the address, then your name. Golem asks for the PIN when you have not typed it since it was opened, or for 12 hours. Then press the website's own sign-in button yourself. If the page asks only for your name first, press the key again on the next page.

- **Agents and your passwords:** no agent, no AI and nobody who texts High John can see or use a password. Golem fills one in only when you press.
- Golem fills in only on the exact website a password was saved for. If nothing shows up on a page that looks right, check the address: it may be a copy.
- On a page that is not encrypted Golem warns you first.
- **Show** and **Copy** ask for the PIN every time. A shown password hides after 20 seconds, a copied one leaves the clipboard after 45.
- Golem does not save what you type on a website. Press the key and **Add one**.
- Passwords are not in your backups. Keep them in Chrome too, or export them there again when you move to a new PC.

The same key puts in your email address, fills in **my details** in a form, and finds somebody's address. Press the star to keep a page as a bookmark; right-click a bookmark to rename or remove it.

**What cannot come over:** sign-ins and cookies, passkeys, saved cards, history, open tabs and extensions. A school can also switch off the export in its profile. Golem does not go around either.

## Notes

Notes for the school day are under **School**, **Notes**. The page opens on an empty note, so you can start typing at once. Everything is saved while you type.

- The notes stand on the left, sorted by day. **Search your notes** also finds words that were read out of pictures. At the top of a note you can change its day and pick its class.
- **Use the camera** shows what your webcam sees. Hold the written page flat and close, press **Take the picture**, and take it again if you cannot read it. **In 3 seconds** leaves you both hands for the page. The camera is on only while you look through it, and it goes off as soon as the picture is taken.
- **Take a screenshot** hides Golem for a moment and takes a picture of your screen. Drag over the part you want, or use all of it. You can also paste a picture, drop one on the note, or press **Add a picture**. Programs you blocked for Golem on the **Computer** page are painted over.
- **Read the writing** turns a picture into text beside it. The picture stays, and you can change the text. A word that could not be read is marked **[?]**, and **Go to it** jumps there. An AI can still read something wrong, so compare it with the picture before a test.
- Golem says where a picture goes before you press: to your AI provider, or nowhere because the model on this PC reads it. **Always** reads new pictures by itself. When you change to another provider, Golem asks again.
- **The lock** makes a note private: no agent finds it, and its pictures never go to an AI on the internet.
- The three dots hold earlier versions and **Delete this note**. Deleted notes, and pictures you took out, can come back for 30 days.
- Ask High John, Apollo or Tutor bot: "What did I write down in Biology on Tuesday?"

In offline mode the bigger model reads pictures, when there is memory for it. The quick one cannot see. Your notes are in every backup. Their pictures are only in one you save yourself with **Export**, up to 150 MB of files, the newest first.

## Agent team and projects

Your agents are in two teams with a lead each:

- **Productivity**, led by **Apollo**: school, assignments, grades, the calendar and scheduling.
- **Development**, led by **Titan**: research, writing, planning, code, and getting things done with your apps.

Press **Compose**, pick **Apollo** or **Titan** and say what you want done. The lead splits the work into tasks, hands each one to the agent of the team that suits it, and writes the result. You can also tell High John, who picks the lead.

To hear how something is going, ask High John, for example "How is my game going?" or "Did I turn in the essay?". He asks the lead and tells you the answer.

The moving picture beside a name shows who is working: a checklist for Productivity, code blocks for Development, a gold ring for High John, a clock for Chronos, an envelope for Eshu and a radar for Gid Bot. **Projects** shows what is running now, and earlier projects below. You can stop a project and continue it later. Agents ask you for the same things Golem does. Under **Agent team** you can add agents of your own.

A project is a conversation. Write in it whenever you like, also after it is finished: the team knows what it did and carries on. Start a message with @ and a name to write to one agent.

To bring another agent into a chat, press **Loop in** at the top or just say it ("loop in an operator"). The chat then becomes a project and keeps everything said so far. Private chats cannot become projects, because they are not saved.

### How answers look

High John and the agents write only what matters. *The answer to your question is in italics.* **What you have to do next is in bold.** When nothing is in bold, there is nothing for you to do. Warnings, and what an agent could not check, stay in the answer in normal letters.

What you asked them to make, such as an essay outline, a plan, code or a research page, stays complete. Answers by text, by email and out loud have no italics and no bold. To have it another way, say so under **Knowledge, Memory, How Golem should work**, or in the locker of one agent.

### Group Chat

**Agents, Development** has the **Group Chat**. It shows every message between your agents: tasks, questions, results, approvals, start and stop. Each project has its own chat. Above each message stands who wrote to whom, and each agent has its own color.

- Write in the box at the bottom. Pick an agent or type @ and a name. Without a name it goes to Chronos.
- When a project is finished or cancelled, its chat is saved in the list. You can read, search and delete it. **Follow up** starts a new chat that links to it.
- **Not part of a project** holds messages that belong to none, such as those with Hermes and update requests.
- Private chats never appear, and neither does what High John asks Apollo or Titan for one. Versions before 9.3.2 did write such questions into **Not part of a project**. When old ones are there, **Look through them** shows each with its answer, and you choose which ones go.
- Showing messages costs no AI requests.

#### Threads

Below each message that an agent worked on is a small line, such as **Thread, 6 steps, working**. Press it, and the thread opens beside the chat. There you see in order what the agent thinks, which tools it uses and what came back, whom it asks, and its result. While it works, you can watch. Afterwards everything stays there to read.

- **How it got there:** what a tool got and gave back is folded. Press **Details** to see it. Keys, passwords and codes are taken out.
- **Write to the agent:** use the box at the bottom of the thread. While the agent works, it reads your message before its next step. Afterwards it answers in the thread, and the finished project stays as it is. To change the project, write in the chat or press **Follow up**.
- **Find a thread:** press **3 threads** at the top of the chat, or open the threads under the chat in the list on the left.
- **What your AI shows:** Gemini, Claude, DeepSeek, Groq and local models give a readable version of their thinking. OpenAI gives none here, so you see the steps alone, and the thread says why. Golem never makes up any thinking.
- **What it costs:** no more requests. Light Gemini models hardly think by themselves, so **Think longer in group chats** makes them think first. Answers then take a bit longer. It never uses more of your free requests for the day. On a paid key an answer costs a little more. To switch it off, press the three dots at the top of a thread.
- Private chats have no threads. A thread is deleted together with its chat.

### Round Table

**Who is active.** Open **Agents, Round Table** to see every agent that is working right now: on a job, on a question in a chat, on a voice call with you, or while it reads your Canvas. Each card says what it is doing, for which chat or job, and for how long. **Everybody**, below, has the whole team, with the page that each one had open last.

**Open its browser.** Press an agent that is active. If it reads web pages, its browser opens on that page and you watch it read on in there. Press **Close** and the browser closes, while the agent goes on with its work.

- **No page open** means that it is thinking or writing. When it goes to a web page, you see it there.
- **On a voice call:** you see what it looks up for you, such as High John looking at your plans. Video calls run online, outside Golem, so they do not show here.
- **Reading, no browser:** in a chat an agent reads pages without a browser until you press it, because that is quicker and takes less memory. At a Round Table job and in Canvas it always has one.
- **Other agents** can look in too, so you can ask any of them "What is everybody doing on the web?" Public pages are open to all. Pages in your Canvas are only for the agents who may open Canvas themselves; the rest just hear that it is Canvas.
- **Private chats:** you see their pages while they are open. No other agent does, and they are gone when the chat has its answer.
- While Golem is locked nothing of this shows. The pictures are never saved, and watching uses no AI.

**A job for both teams.** Some jobs need both teams: "Plan my practice around my calendar, find three drills, and make me a timer." The Round Table is for those.

1. Write the job and press **Give it to Chronos**. You can also ask Chronos in his own chat.
2. Chronos writes the plan and chooses who sits at the table. Gid Bot checks the plan, starts it and watches it. If the plan used something from a web page or an email, Gid Bot asks for your yes first.
3. Watch them work. Each agent has a card with the screen of its own browser. Click a card for a closer look, its task and its result. A gold line across the table is a result that was handed over, a silver one is somebody looking at another one's screen.
4. The result shows below the table when the last one is done. **Chat** has everything they said.

**AI requests.** Each notch on the rim is one request to your AI. Choose 15, 30 or 60 for one job. When a job reaches its limit, you can let it go on with 10 more. With a free AI plan an agent sometimes has to wait a minute; its card says so, and it goes on by itself.

**Stop** ends everybody at once. **Continue** does only the parts that are still open. One job runs at a time, the next one waits.

**Their browsers** run hidden on your PC and cost nothing. They have none of your sign-ins and are empty again when the agent is done. They only open and read public pages. They never type, sign in, send or download. All agents can look at these pages, as above. At most five are open at once, and one that is not used for some minutes closes. What an agent found in your email, calendar or files goes only to agents whose locker allows it.

### Lockers

Press the name of an agent in the Group Chat, or **Agents** there, to open its locker. You can switch the agent off, set how far it may go in each area, close single tools, choose its AI, add instructions, or make it silent. A locker only takes away: what **Systems, Permissions** does not allow stays closed. Each change is listed at the bottom with **Undo**.

### Chronos, Eshu and Gid Bot

- **Chronos**: ask "Is it possible to ...?". It looks at your projects and at Golem's code. When the team can do it, a **Start project** button appears. Nothing starts before you press it.
- **Eshu** sends you every email from Golem and tells you when a project is done. Start a message with a name, such as "Titan: how far are you?", and it passes your words on.
- **Gid Bot** follows each project. When a test fails, the work goes back, twice at most. When a step needs your yes, Gid Bot asks in the Group Chat.

### From an idea to a project

1. In the **Group Chat**, tell **Chronos** your idea. He says if and how it is possible, and writes the starting prompt.
2. Press **Start project**, and CodeBot writes the code. Or press **Start, ChatGPT writes the code**.
3. With ChatGPT: press **Copy the prompt**, paste it into ChatGPT, copy the whole answer, and press **Paste the answer**. The project waits until then.
4. Reviewer opens the code in a closed-off test window. When it breaks, press **Copy what is wrong** and give that to ChatGPT. When it works, Gid Bot asks for your yes. Nothing is used before that.

Golem can test pages and pictures. Other code, such as Python, cannot run in Golem, and Gid Bot says so.

### Research with Chronos

Open **Agents, Productivity, Research notes**, and type a topic. The browser opens with Chronos beside the page. Ask, open the sources he names, and press **Save to notes** under an answer you want to keep. The notes are sorted by topic, with their sources, and are in Knowledge too.

### What High John remembers

High John can use everything Golem keeps on your PC: saved memories, chats with every agent, projects, group chats, your class notes, Knowledge, school, calls and texts. Ask him the way you would ask a person: "What did I say about the robotics fair?"

- **Knowledge, High John's memory** has a switch for each kind, and a field to try what he finds. **On calls right now** shows what is still missing before he remembers there, in the order to fix it.
- Items marked **Private** stay out until you switch on **Private items too**. Keys, passwords and codes never go in.
- **Memory in texts and calls** is off at first. Switched on, a small copy goes to your own Cloudflare account, so he remembers with your computer off. Tutor bot then finds your classes, your notes and what you found hard before. Switching it off deletes the copy.
- **Supermemory** is not needed. With a key connected in the tab next to it, he also finds what it worked out about you. Its terms say 18 or older, so ask a parent first if you are not.
- What you tell him to remember by text or on a call waits in **Knowledge, Memory** for your yes.

### Text High John

You can text High John and get an answer while your computer is off. While it is on and Golem is open, your texts work like typing in Golem.

1. In [Sendblue](https://dashboard.sendblue.com), copy your API key and API secret. On the free plan, also add your own phone as a contact and text the number once.
2. On [API Tokens](https://dash.cloudflare.com/profile/api-tokens) in a free Cloudflare account, create a token from the template **Edit Cloudflare Workers**. It is used once and not saved.
3. Open **Systems, Texting and calls, Set up**. Paste the keys and the token, and type the Sendblue number and your own phone number. Never paste a key in a chat.
4. Press **Send test**, then text back.

High John works from a copy of your schoolwork, calendar and tasks, which stays as it was while the computer is off. From that copy nothing can be changed. What you ask High John to save shows up in your inbox in Golem with **Add to planner**.

**Do things in Golem:** while Golem is open, a text runs in Golem itself, not on the copy. Text it like you type it:

- "What is running right now?" or "How far is the game project?"
- "Titan: how is the backend going?" An agent's name and a colon in front, and the text goes to that agent.
- "Add tape to my list for Friday" or "Start a project: a page for my workouts".
- "Stop the game project", "go on with it" or "run the Canvas check".

Everything runs in a chat called **By text**, under **Chats**, with the same agents and the same rules as in Golem. What takes longer says "Give me a moment." first. A project texts you when it is finished or stuck.

- **What asks you in Golem asks you by text.** Reply YES for your lists. For your calendar, and for anything that reaches somebody else, reply with the code in the text. After 30 minutes the question is closed and nothing is done.
- **iMessage or SMS:** Apple checks who sends an iMessage. The number on a plain SMS can be faked, so before an SMS does anything, you send back a code that Golem texts to your phone.
- **Never by text:** spending money, security, permissions, keys and passwords, deleting for good, and steps on the computer itself. They wait in Golem for you.
- **When Golem is closed or the PC sleeps,** High John says so and answers from his copy. He offers to keep your text for up to twelve hours, and Golem does it when it is back. A text that is more than 15 minutes old asks you first.
- **Turn it off:** text "texting off", or use the switch **Let my texts do things** in **Systems, Texting and calls**. Only on this PC can it be switched on again. There you also choose what may be allowed by text, how many texts a day count, and see everything that came from your phone.
- **Lost your phone?** Switch it off there first. Whoever holds your phone unlocked can text like you.

Pictures in a text are not looked at yet, and emails to other people are off for texts until you switch them on.

**Without that switch,** he can still look things up in Golem: when the answer is not in that copy, such as a grade or a project, he texts "Give me a moment.", asks Golem on this PC and its agents, and texts you the answer. Golem has to be open; it may be locked or frozen. If it is closed or the computer sleeps, he says so, and you get the answer when Golem is back within twelve hours. After that, ask again. Then he can only look, and nothing in Golem is changed or approved by text.

**Ask about anything on the web:** text "Did the Kraken win?", "When does the gym close today?" or "What does a red panda look like?". High John searches, opens the page with a browser in the cloud, and texts you the answer, also while your computer is off.

- **Pictures:** when you ask for one, or when seeing it helps, he sends the top photo or a screenshot of the page with his answer. Nobody looks at the picture first, so now and then it shows the wrong thing.
- **Your rules for pictures:** **Pictures by text** in **Systems, Browser**. Switch photos or screenshots off, take photos from Wikipedia only, block words and websites, and choose the smallest photo and how many web looks he gets in one day. The filter for adult and harmful pictures is always on.
- **Free:** the browser is part of your own free Cloudflare account. He stops at 40 looks and about nine browser minutes a day.
- **What he cannot do there:** sign in, fill in forms or buy something. Some websites do not let such a browser in; then he answers from the search and says so.
- **Privacy:** your search words go to Tavily, or to Wikipedia when Tavily does not answer. Pictures lie in your Cloudflare account so that Sendblue can fetch them: their address works for about an hour, and then they only wait there until Golem on your PC has them, 30 days at most.
- **Photos in the conversation:** the ones you text and the ones he sends show up under **The conversation** in **Systems, Texting and calls**. Press one to see it larger or save it. They are encrypted on this PC, no AI sees the ones you send, and **Clear it here** erases them. A photo in an iPhone's own format (HEIC) can only be saved, and videos stay out.
- **Turn it off:** the switch **Look on the web** in **Systems, Texting and calls**. If you set up texting before version 9.23, press **Set up again** there once.

**Get a reminder by text:** text High John "remind me to charge my GoPro at 7 PM", "remind me in 20 minutes to stretch" or "remind me every weekday at 7 AM to pack my stick". He texts back the day and time he set, and the reminder comes as a text at that time, also while your computer is off. Golem does not remind you a second time on the screen.

- **Times** are on the clock of the computer Golem runs on, also when the clocks change. An hour without AM or PM means the next one that comes, but not at night. When he cannot tell the day or time, he asks.
- **Your own words:** text "at 7 PM text me: grab your stick" or "text me 'you got this' every weekday at 7 AM". At that time you get exactly those words, with nothing before or after them. He texts back the words and the time first, so you can see that he got them right.
- **See, change or cancel them:** text "what reminders do I have", "move the GoPro one to 8" or "cancel the GoPro reminder". The list is also in **Systems, Texting and calls**, with a **Cancel** button.
- **When a text cannot go out,** he tries once more. If that fails too, Golem shows it and he tells you with his next answer. Up to 50 reminders at once, and a year ahead.

**Get something by email:** text "email me my homework list". High John texts "Give me a moment.", Golem writes the email, Eshu sends it to your own address, and he texts you that it went out, or why not. It can never go to anybody else. Golem has to be open, like for other questions, and Eshu's inbox has to be switched on in his locker. Up to ten a day.

The switches are in **Systems, Texting and calls**: **Look things up in Golem** is on. **Email in those answers** is off. For what you told him before, switch on **Memory in texts and calls** in **Knowledge, High John's memory**. Each question like this uses your AI a few times, and one more text at Sendblue.

### Home, and calling High John

**Home** is the first button on the left. High John is the black hole in the middle. Apollo and Titan are the suns, their agents circle them as planets, and Chronos, Eshu and Gid Bot circle High John. One full turn takes an hour. Every planet has a circle of its own angle, so turn the galaxy to its side to see how deep it is.

- Under a planet stands what that agent is doing right now. No line means that it has nothing to do.
- A spaceship with a line means a connection, such as Canvas or the web. It leaves when the connection ends.
- Bright gold with an exclamation mark means that something needs your OK.
- Press an agent to write to it, open its project or open its locker.

Look at it from wherever you like:

| Do this | What happens |
| --- | --- |
| Drag, or the arrow keys | Turn it round and tilt it |
| Scroll, or + and - | Come closer or go farther away |
| Drag with the right button, or with Shift | Move it |
| Double-click an empty place, or 0 | Back to how it was |

The three buttons at the bottom right do the same. The planets always move by themselves, slowly. Golem remembers your view until you close it. When there is no room for every name, those who rest give way; point at a planet to see who it is.

**Press High John to call him.** He answers out loud, and you can talk over him. He knows your plans, your memories and what your agents are doing, and he can ask the rest of Golem for email, grades or the web. A change still needs a press on **Allow**. The call shows in the notch at the top, on every page. Press **Hang up**, Escape or High John again to end it. This needs your Gemini key in **Systems, AI**, and nothing else. The words are under **Calls**.

#### High John gets around Golem for you

On a call, ask High John to show you something or do it for you. He works only inside Golem's window; the rest of the PC is Athena's part. A gold ring shows what he touches, and the call goes on while the page changes.

- **Open anything by name:** "Open my planner", "Show me the text size", "Go to the history essay". It works for pages, settings, chats, assignments, projects, agents and their lockers, group chats, emails, creations, automations, research, notes and colleges. When two things fit, he asks which one.
- **Move around:** "Scroll down", "Go back", "Close this", "Search for backups".
- **Use a page:** "Add an assignment called Poster, due Friday", "Make it light", "Tick off the lab report".
- **Ask how it works:** "How do I share my calendar with you?" He looks it up in Golem and can take you there.

Before anything that sends, deletes, publishes, installs, pays, or changes an account or security, he asks out loud. The ring then says **Say yes or no**, and Golem listens for your own yes. While he asks, the microphone is closed for a moment so that he cannot hear himself, so answer when he is done. Anything unclear counts as no. Your mouse and keyboard keep working all the time.

He never types a PIN, password or key, never presses **Allow** on a question from Golem, and cannot unlock or unfreeze Golem. He cannot read a website that is open in the Browser; the **Ask** button there can. Locking or freezing Golem ends the call.

Golem opens on Home, also when you open it again from its icon next to the clock. If you had half a message in a field, it stays where you were. To open Golem on something else, go to **Systems, Look** and choose under **Start**.

#### Ask High John how Golem works

High John and Chronos know how all of Golem works, down to its code. Ask in chat, on a call, by text or on a video call:

- "Where do I turn that off?" or "How do I get reminders by text?"
- "Why did that check fail?", "What is switched off right now?" or "Which version is this?"
- "Which file does the lock?" or "What came with 9.1?"

He looks it up before he answers, and says so when he does not know. In chat you see it as the step **Look at how Golem works**. He cannot change the code. A change to Golem goes through **Update Requests**, and what needs your yes still needs it.

By text and on video calls he uses a copy, so it works with the PC off. He then says from when it is. Your names, files, messages and keys are not in it. Switch it off with **How Golem works** in **Systems, Texting and calls**.

### Video call High John, Tutor bot or Chronos

They hear you, see what your camera sees, and answer out loud. It is a private web page and not Apple's FaceTime.

1. Set it up in **Systems, Texting and calls, Set up**. For calls alone, leave the Sendblue fields and your phone number empty and paste only the Cloudflare token.
2. On your computer: open **Call** and press **High John**, **Tutor bot** or **Chronos**. The page opens in your web browser and uses your webcam. For Chronos there is also a **Video call** button at the top of his chat, in his menu on Home, and under **Agents**.
3. On your phone: scan the code from **Call from your phone**, or text High John "video call" and open the link. To call again without a new link, press **Keep this device signed in** and save the page as a bookmark.
4. Allow the microphone and the camera when the browser asks.

**When Golem says "Set up again":** the helper online is from an older Golem, because Golem does not keep your Cloudflare token and cannot renew it by itself. Press **Set up again** in **Systems, Texting and calls** and paste a new token. Your numbers and keys stay. Without it, calls and texts still work, but not what is new there.

**Marks on your screen:** ask any of them for an arrow, a highlight or a ring, such as "put an arrow on the red mug", "highlight both cables" or "track the ball". "Highlight this" moves the mark to the new thing. "Also highlight this", "and can you highlight this" or "in addition" adds one and keeps the others. Up to six marks at once, and each follows its thing. When the thing leaves the picture its mark goes away, and it comes back with it. Golem looks for it for half a minute. "Take the arrow off the mug" removes one, **Clear marks** removes all.

**High John at his desk:** on a video call a small High John sits at his desk beside your camera picture. His mouth and head go with his real voice, he listens and nods while you talk, and now and then he does one of 15 small things, such as tipping his hat, sipping his coffee or checking his pocket watch. Which one comes when is chance. With your camera off he gets larger. **Hide High John** sends him away, and your device remembers it; **Show High John** brings him back. He is drawn on your own device, so he costs nothing and sends nothing. If your device cannot draw him, or asks for less motion, the call works the same: he stays away, or he sits still and only talks. Tutor bot and Chronos have no figure yet.

**Talking over them:** on a video call they finish what they say. A noise does not stop them. Say "stop", "wait" or their name, or simply talk to them, and they stop and listen. A loud television close by can still stop them.

**Brainstorm with Chronos:** tell him what you want to make or get done, and show what you have. He gives a few ways, looks things up on the web when he has to, and keeps an idea when you like it. Golem then offers it with **Save to Research notes**. He sees your projects and research notes only when you switch on **Projects and research notes** in **Systems, Texting and calls**.

**A GoPro or another camera:** press **Switch camera** and pick it. Golem remembers it for this computer.

1. On the computer, install GoPro's own Webcam app. It works with HERO8 Black to HERO13 Black.
2. On a HERO8 or HERO9, set **Preferences, Connections, USB Connection** to **GoPro Connect**.
3. Connect the GoPro with its USB cable and wait until the app shows its picture. Then it is in the list. Its microphone cannot be used, so Golem hears you through the computer.

**Sharper pictures for Gemini**, under Switch camera, helps with small print and small parts. Each picture then takes about four times as many tokens. The picture you see yourself is always the full one.

**Tokens:** the first field in the row of buttons is what Gemini counted for this call so far. It goes up after each answer. Press it for more.

**Tutor bot's voice:** open **Systems, Texting and calls**, press **Play** to hear a voice and press its name to choose it. It counts from the next call on. On a call he is asked to speak as an African American man in his fifties, whichever voice you pick. Google has no voice that is made that way, so it can come and go; **Play** gives the voice without it.

**Your calls** are on the **Call** page, with their length, tokens and words. Press one to read it or to delete it. A video call shows up there once Golem on your computer is open.

Hold a page still and press **Look closely** for small print or handwriting. Tutor bot reads the problem back first, so tell it when it read something wrong. For algebra he works each step out exactly before he says that it is right. Under **Tutor bot** on the call page, press **Math** or **French** to start with that right away.

The red sign means that the camera is on. Leaving the page ends the call. A call can last 30 minutes, and there are two hours a day. How many calls Gemini's free plan allows in a day is up to Google.

If your own texts get no answer, open Settings, Apps, Messages, Send & Receive on your iPhone and start new conversations from your phone number, not from an email address.

### Email from Golem

Everything that Golem emails you comes from Eshu, and each email says which agent it is from.

1. Open **Agents, Lockers, Eshu**. Paste the AgentMail key of the account that has Eshu's inbox and press **Connect**. **Where to find it** shows how to get the key. Never paste a key in a chat.
2. Check **Inbox of Eshu**. It has to exist in AgentMail already.
3. Type your own email address, press **Save address**, and switch on **Use this inbox**.
4. Press **Send test**. It should arrive once, from Eshu, with the name of the agent you chose. If it does not, look in your spam folder.

Until this is done nothing is emailed, and everything stays in Golem.

**What Eshu emails you** has a switch for each kind. Work that is due, missing or not turned in, questions that need your yes, and finished projects are on. Grades, new assignments and calendar changes are off. An email waits a few minutes, and what you saw in Golem by then is not sent. There are at most 8 of these a day, and none while you sleep.

You can answer an email from Eshu, or write to that inbox. Start with a name, such as "Writer: how far are you?". Words in such an email never approve anything.

### Writing to Chronos, and approving by email

1. Set up Eshu first, because every answer comes from there. In AgentMail, check that chronos-t@agentmail.to and gidbot@agentmail.to exist, in Eshu's account or in the one from **Systems, Accounts**. Golem never makes them. Then press Refresh in **Systems, Accounts**.
2. Open the lockers of Chronos and Gid Bot and switch on **Use this inbox**.
3. In Gid Bot's locker set a password of at least 12 characters. Use one that you use nowhere else, and never type it in a chat.
4. To allow something, answer Gid Bot's email with **yes** and the password on the same line. To refuse, answer only **no**.

Golem checks the sender, the question, the time and the password, and each answer counts once. After five wrong passwords this switches itself off. The copy of your answer stays in your own Sent folder, so delete it there if other people use that mailbox. Security, permissions, keys and deleting for good are not allowed by email unless you switch them on.

**May approve tested steps alone** is off. When on, Gid Bot may say yes by itself to six kinds of changes to your own lists: adding or changing a task, adding or ticking off an assignment, logging training, and adding a tournament. Each one is tried and undone on a copy first, and you can undo it.

### Shared memory and Athena

The shared memory of Chronos and Gid Bot is off. Its switch is in Chronos' locker, with the expected use of your free Supermemory credit. It holds the Group Chat without keys and passwords.

After each project Chronos writes a short briefing for Athena. Athena gets it as soon as it runs while Golem is unlocked. It is also a note in **Knowledge**.

### Athena

Athena is an app of its own that sees your whole screen. It comes with Golem and is kept up to date by it. Until version 3.0.0 it was called Anansi. It answers to both names, and your keys, settings and history stayed.

- **Click Athena** in the main menu to start it, or to talk to it when it is running. **Right-click** it for its page.
- **Update.** When Golem brings a newer Athena, it is put in place within a few minutes, once Athena is not busy. Its settings are copied first, to `%APPDATA%\Anansi copies`. **Go back** brings the one from before back, and it then stays until Golem brings a newer one.
- **The same job for many things.** Say "rename these 40 photos" or "do this for every row". Athena does the first one itself, writes a script from exactly that, and the script does the rest. Its big view shows how far it is, with Stop, Undo and Save script.
- **Athena's settings** opens its own settings window. Its keys are kept by Athena, not by Golem.
- **Remove** takes it off the PC. Its settings and keys stay unless you tick the box. Removing Golem does not remove Athena.
- **What they tell each other.** Golem gives Athena a guide to its menus and the notes about finished projects, and tells it whether Golem is locked and whether you are on a call. Athena tells Golem whether it sleeps, listens or works. Golem cannot make Athena click, type or send, and Athena cannot press anything in Golem through this.
- **On a call with High John:** say "Athena" first when you mean Athena. High John then does not listen until Athena is done. Everything else is for High John. He is for what is in Golem, Athena for the rest of the PC.
- **Locked or frozen:** Athena does not show, say or use the project notes until Golem is open again.

How to talk to it is in [Athena's own guide](../anansi/README.md).

### Which AI your projects use

Projects use a stronger AI than your normal chats. So do chats in which you ask Golem to make a page, game, tool or picture.

- **AI for all projects**, on the Projects page, sets it for all of them. **Best free one** picks the strongest free model your key can use.
- The button at the top of a project (**AI**) sets another one for that project only.
- To use OpenRouter: pick it, press **Get a key**, paste the key there and press **Use this**. Only `openrouter/free` and models that end in ":free" cost nothing.
- The strongest free models allow about 20 requests a day, OpenRouter's free ones about 50. One project can use a good part of that. Then Golem carries on with its own AI and says so under the answer.
- Switch it off under **Systems, AI provider, Creation boost**.

## Golem's habits

Golem and its agents come with 26 habits: how to plan, code, find bugs, test, check facts, research and write. The one that fits your request goes along by itself. Each update brings the newest ones.

- See or read them: **Skills and plugins**, **Installed**, **Golem's habits**. There you can also switch them off, or copy and change them.
- Start one yourself: type **/** in a chat.
- With Supermemory connected, a copy is kept there. Switch that off in **Knowledge**, **Supermemory**.
- They are instructions, not training. The AI you picked stays the same AI, so hard jobs still depend on it.

## Creations

Ask for something you want to keep: "make me a page that quizzes me on Spanish verbs", "write a packing list for Sandstorm", "write a Lua script for a stamina bar", "draw the field with our ride". It opens next to the chat.

- **Preview** shows it working, **Code** shows what it is made of.
- **Ask for a change** puts you in the message box. To change the text yourself: the three dots, **Change it myself**.
- The arrows at the bottom go through the versions. **Use this version** brings an older one back.

Golem tests a new page: it opens it out of sight, runs up to ten checks made from your request, tries a phone width, and fixes what fails. Open **What Golem checked** in the chat to see each one. Trust that list more than what the agent says about its own tests. The checks are written by the AI too, so a wrong check can happen.

Is it still not right? Let Claude fix it:

1. Press **Fix with Claude** under its card in the chat, or at the bottom when it is open. Say what is wrong, press **Copy for Claude** and paste it into a chat with Claude.
2. Copy Claude's whole answer, the code and the explanation, and paste it into the same window. Press **Save the fix**. On the Creations page, the three dots, **Paste a fix from Claude** does the same and finds the creation by itself.
3. Golem saves it as a new version and writes notes on what was wrong. Notes that fit go along with later projects and creations. The three dots on the Creations page, **Notes for later projects** shows them, and you can delete each one. The AI model itself does not change.

A page made here has no internet, so it cannot load outside pictures, maps or scripts. Golem keeps what you type into it, up to 200 KB for each page, if the page saves it. To start fresh: the three dots, **Clear what is saved in it**. A downloaded copy in your browser has its own memory. React components and Mermaid diagrams, which Claude can show, are kept as code but not shown as a preview.

### Everything your agents made

Whatever Titan's team makes is linked right where you asked for it: in the chat, in the project, under each finished task, in the Group Chat and its threads, and at the Round Table. That goes for creations, notes, research, email drafts, planner tasks, calendar events, new tools, update requests, and pages made in a connected app. Press a link to open it.

**Agents, Creations** has all of it on one page, newest first, with what was made before this page existed.

- Search by name, or pick a kind, an agent or a project.
- The name on the right leads back to the chat or project it came from.
- What was deleted since stands at the bottom. **Take them off the list** clears it.

What was made in a private chat is never on this page. Golem marks a link **Deleted** when the thing is gone.

### GitHub Copilot, for code

The agents of your Development team can write code with GitHub Copilot, on the plan of your own GitHub account. The student plan works.

1. Open **Systems, Connections, GitHub Copilot** and press **Connect GitHub Copilot**. Golem downloads GitHub's own Copilot program, about 97 MB.
2. GitHub's page opens in your usual browser. Sign in and allow it. It also asks for access to your repositories and gists: GitHub asks that of everybody who uses this program, and Golem gives Copilot nothing to open or change them with.
3. If Golem says **Copilot is not on yet**, follow the steps it shows, then press **Check again**. GitHub may ask you to sign in once more. If GitHub only offers plans that cost money, do not buy one: the student plan can take some days.
4. Switch it on for an agent. CodeBot is the one to start with. For a single project, open it and press its AI button.

Good to know:

- **Credits.** Your plan has a set amount for each month, and the page shows what is left. A big page can use many. When they are gone, Golem's own AI carries on and says so.
- **Which model** answers is Copilot's choice on the student plan. The answer says which one it was.
- **It asks like the others.** Copilot cannot run commands or open files by itself. It has the tools of that agent, and your permissions count as always.
- **Offline mode** switches it off.
- **Disconnect** signs out, removes the program, and gives the agents back what they had.

### The Studio: photos, videos, 3D models and games

Your **Animation Agent** in the Development team makes photos, videos, 3D models and games. It works with Blender, a free program that runs on your PC. For videos it can also use Autodesk Maya, if you have it. Golem finds both by itself when they are installed.

1. Open **Tools, Studio** and press **Connect Blender**. Golem tries out how fast your PC draws; that happens once. If it says there is no Blender, press **Get Blender, free**, install it and press **Look again**. It needs version 4.2 or newer.
2. Say what should happen, choose **Video**, **3D model** or **Game**, and press **Make it**. You can also ask in a chat: press **Compose** and pick the Animation Agent, or give Titan a bigger job.
3. The agent writes the scene, looks at test pictures and puts right what is wrong. Then your film is made in the background, picture by picture, and you see it fill a strip of film.
4. When it is ready, it plays on the Studio page and you hear about it in the chat. **Save** gives you an MP4.

**Photos.** On the Studio page press **Photo**, pick a shape and a size, and say what should be in it. Your agent looks at one small test picture first. Then the photo comes out bit by bit, next to the chat; that takes minutes, and longer for 4K. Under the finished photo you can give it another shape or size, and save it as a **PNG** (exact) or a **JPG** (smaller, opens everywhere). Click it to look closer. Change it by saying so, for example "make the light warmer". Older versions stay, and the three dots delete it.

A photo here is a 3D picture that Blender draws on your PC. It costs nothing and needs no internet, apart from the AI that writes the scene. It cannot show real people or known characters, and your agent says so when you ask for that. When a very large photo needs more memory than is free, Golem makes it one size smaller and tells you.

**Blender or Maya.** When both can be used, Golem asks which one should make your video, in the chat or on the Studio page. Press one. Tick **Always use this one** and it stops asking; **Program for videos** under **How it is made** changes that again. Golem also does not ask when you name one yourself, for example "make it in Maya". Photos, models and games are always made in Blender. The three dots on a video make it again in the other program.

**To use Maya** you need Autodesk Maya 2022 or newer on this PC and an Autodesk account of your own. Autodesk gives students free access, for school and learning only: nothing you sell or earn money with. Install Maya, open it once, sign in and close it. Then open **Tools, Studio**, go down to **Autodesk Maya** and press **Try Maya**. Golem starts Maya without its window and makes a short test clip. If something is wrong, you see what Maya itself said. Maya draws with your graphics card, and it takes longer to start than Blender.

Good to know:

- **It takes time.** On a slower PC a film of six seconds can take from some minutes to more than an hour. The page says how long is left. You can **Pause** it, close Golem and go on later: nothing that is made gets lost. Smaller films are faster: choose the size under **How films are made**.
- **Change it** by saying so, for example "make the sky orange" or "let the ball bounce twice". The film is then made again. The three dots offer another size, a picture from the film, and a Blender or Maya file, so you can go on by hand.
- **Say it well.** Say who or what is in it, what happens first and last, and the mood. Two or three things that happen are better than ten.
- **3D models** open beside the chat. Drag to turn them. **Save** gives you a GLB file, which Blender and most game programs can open. Roblox Studio can import GLB files too.
- **Games** are web pages with 3D inside and play in Golem or your browser, with the arrow keys or a finger, also without internet. Ask for the models first, or just for the game.
- Films have no sound. People are simple figures, not real faces.
- Films and models stay on this PC and are not in the backups you export, because they are large. The scene is, so a film can be made again.

### Investments: your stocks and the Investment bot

**Tools, Investments** is where you write down the stocks and funds you own. Golem then finds out about them. It only looks things up and keeps your list: it cannot buy or sell, and it never signs in to a broker or a bank.

1. Press **Add a stock**, type a name or a symbol, and pick it. How many shares you have and what you paid are optional. Golem knows companies and funds that are traded in the US.
2. Press a stock to open it. You see its numbers with the report each one comes from, the top stories with outlet, day and link, and what the company told the SEC lately.
3. Press **Research it**. The **Investment bot** reads the numbers and the top stories and writes what is good, what is risky and what to watch. Next to each line is what it rests on.
4. **Ideas** shows other companies to look into. Choose any industry, one like yours or something different, and **Steady** or **Growing fast**, then press **Find ideas**. **Look closer** opens one, and the three dots hold **Add to my stocks** and **Not for me**.

**Or tell High John what you bought**, in a chat, on a call or by text: "I bought 2 shares of Apple at 230". He writes it on your list and says which stock he wrote down. If you had some already, the shares are added up and the price becomes the average. When Golem is not sure which company you mean, he asks. Shares and price are optional, and what you leave out stays empty. At first you get a question to allow it, and by text you answer **YES**. To skip that, set **Golem's own lists** to **Reversible changes** in **Systems, Permissions**. To change or remove a stock, use the page.

You can also ask in a chat: press **Ask the Investment bot**, or write its name. It is on Apollo's team, under **Agents**.

Prices need a free key, everything else works without one:

1. Open **Investments, Sources and privacy**, and there the page of Alpha Vantage. Read their terms and get the free key.
2. Paste it on the same page of Golem and press **Save key**. It brings closing prices, up to 25 looks a day, what is inside a fund, and news when GDELT is too busy.

Good to know:

- **It can be wrong.** Research is written by an AI. Golem leaves out lines with a number that is in none of the sources, promises, and orders to buy or sell, but it cannot find every mistake. Talk to somebody you trust who knows about money before you decide something.
- **Prices are not live.** They are the closing prices of the last trading day, or older when the looks of the day are used up. The day stands next to them.
- **News can take a minute.** GDELT is free for everybody and often busy. Golem asks up to three times, then looks with your price key and your web search. If nothing answers, the page says so, and the numbers are there all the same.
- **Ideas do not look at the price.** A good company can still be an expensive stock.
- **Who knows your stocks:** only the Investment bot, in its own chat. High John and the others see neither the list nor that chat, unless you switch on **Share with High John and the other agents**. How many shares you have is a switch of its own. Texts, calls and emails never tell any of it. High John can write down a stock you tell him about, but that does not open the list to him. What you say to him stands in that chat or text like everything else you tell him.
- **What leaves this PC** is listed on the same page: company names and symbols go to the SEC, GDELT, Alpha Vantage and your AI, but never how many shares you have or what you paid, unless you let the bot see them.
- **News on your stocks** is a check that looks by itself every weekday at 4:45 PM. It is off until you switch it on, and it uses no AI.
- When the SEC turns Golem away, it wants a contact address. You can write one at the foot of **Sources and privacy**.

### Bridge against bots

Open **Tools, Investments, Bridge**. You sit South and play with North against East and West. All three are scripts on your PC: no AI, no cost, and it works offline.

- **Bidding:** point at a call to read what it would tell the others. Press a call that was made to read what it means.
- **Playing:** cards you may not play are grey. When your side has the contract, you play both of your hands.
- **Hint** shows what the bots would do with your cards. **How to play** has the rules in short.
- A game has four deals. It is kept, so you can leave and go on later.
- The bots bid a simple Standard American, without transfers and without asking for aces. They never look at hidden cards.

## Hermes

If you run Hermes Agent, open **Systems**, **Accounts**, **Connect Hermes** and follow the three steps there. After that Hermes is one of your agents: write to it, loop it in, or tell Golem to ask it something. Golem shows you each prompt before it sends it, unless you switch that off. When Hermes wants to run something, you get the question in the chat.

## Usage

**Systems, Usage** starts with one number: every request to an AI from Golem, your texts and calls, Crew and Athena together, today, in 7 days and in 30 days. Under it stands who sent them, and which AI answered. Each request counts once.

- **Nothing is guessed.** A part that keeps no count yet is named, and the number says that it is without it. What a model on this PC answered stands apart, because it uses up no limit. Web searches, browsers and email are not AI requests and have their own cards.
- **Crew:** your own team of agents, the app that calls itself Poseidon. It sends its requests itself, so it has to count them itself. Press **Count Crew** on its card once, then close Crew and start it again. Golem puts one small file into Crew's folder and one line into its `main.js`, and keeps the old `main.js` beside it. From then on Crew writes down how many requests and tokens it uses for each AI: no words, no files, no keys. **Stop counting** takes both out again. If Golem does not find Crew, show it the folder with "Start Poseidon" in it. After you put a newer Crew over the old one, press **Count Crew** again.
- **Texts and video calls** run online, so their helper counts what it asks Gemini, and Golem fetches that count. An older helper does not count yet: press **Set up again** in Systems, Texting and calls.

Below that is a card for each key. A card shows how much was used, where the requests came from (the Golem chat, each agent by name, projects, Research, Notes and so on) and the limit.

- **Limits:** a bar for each model or kind of use. "About" means the number comes from other websites, because Google does not publish it. When Google or Groq names the real number, Golem uses that one. OpenRouter tells Golem how many free requests are left today. Claude, ChatGPT, Grok and DeepSeek have no free limit: you pay for what you use.
- **Athena** keeps its own count on this PC, and Golem reads it. Golem does not open Athena's settings or keys. The card is split by AI.
- **Gemini for Golem:** counted by Golem, with your texts and video calls. Google does not let apps look this up with a key, so the official number is on [Google's page](https://aistudio.google.com/usage).
- **Crew's Gemini key:** Golem can only check that the key works, for the same reason. The button opens Google's page.
- **Tavily:** credits used and left, from Tavily itself.
- **Steel:** browser hours this month, added up from your sessions. What is left of your credit is only on Steel's own page.

| Keys | What happens |
| --- | --- |
| Ctrl + Shift + G | Show or hide Golem, from any app |
| Ctrl + Shift + Space | Talk to Golem |
| Ctrl + Alt + S | Stop everything Golem is doing on the computer |
| Ctrl + K | Find a page, chat or setting |
| Ctrl + L | Lock Golem with your PIN, from anywhere in Golem. Asteroids knock the lock screen away when you unlock. Its switch is in Systems, with the colours and text |
| Ctrl + Shift + L | Freeze Golem: you can go through the menus and scroll, and nothing else works. Press it again and type your PIN to go on |

**Search:** click the bar at the top or press Ctrl+K. It finds settings, tools, plugins, tabs, chats and Windows' own settings pages.

### Lock or freeze

Both need a PIN. Set it in **Systems, Privacy and lock**.

- **Lock (Ctrl+L):** the lock screen covers everything until you type the PIN. It also works while you type, on a call and in a website in the Browser. Projects of your agents go on behind it, and whatever needs your yes waits for you. The Round Table and your own chats stop.
- **Freeze (Ctrl+Shift+L):** everything stays in sight. You can go through the menus on the left and scroll, also in a website. No button, field, call or link works until you press Ctrl+Shift+L again and type the PIN. Work that agents are doing goes on, but a question that needs your OK waits. If Golem is closed while it is frozen, it opens locked.

### Your songs

Add your songs under **Systems, Songs**: press **Add songs** and pick as many as you like, press **Add a folder**, or drop them on the page (MP3, M4A, WAV or OGG, up to 60 MB each). One starts with the asteroids when you unlock Golem and plays while Golem is open. Locking ends it, and the next unlock brings the next song.

- **At the top:** pause, the name of the song, and the next song. Click the name for the whole list, the volume, and what comes when a song ends: loop it, play the next, or stop.
- **The list:** click a song to play it. In **Systems, Songs** you can also move, rename and remove songs.
- **At each unlock:** the next song in the list, any other song, or the same one again.
- **Keys:** the play, pause, next and previous keys of your keyboard work too.
- **When they wait:** while you talk to Golem or Athena, on a call, while a page in the Browser plays, and while Golem is frozen, minimized or closed to the clock. After a video call in your web browser, press play to go on, because Golem does not see when that call ends.
- **With "Hey Golem" on**, loud music from your speakers can keep Golem from hearing you. Headphones or a lower volume help.

The songs stay on this PC, encrypted like your other files. They are not in the backups you export, so keep your own copies.

### Menu sounds

Menus, buttons and switches click like machined metal. There are eight sounds: the mouse moving onto a menu button, a click, a menu that opens or closes, a switch that goes on or off, something that worked, and a mistake.

- **Louder, quieter or off:** **Systems, Menu sounds**. They are on at first, at half volume.
- **With a song:** they play over it and do not stop it.
- **When they are silent:** while you talk to Golem or Athena, while Golem reads aloud, on calls, and while Golem is locked or frozen. After a video call in your web browser it can take a minute or two until they are back.

### Menu use

**Systems, Menu use** shows how many times you opened each tab and each entry of its menu, the most used first, and what you never opened. Use it to decide what should move up, down or away.

- **By tab** shows every tab with its own entries. **All menus** puts every entry in one list.
- **What counts:** a click, a key, or a result you pick in the search. Going back, Golem's start page and pages that an agent or High John opens do not count.
- **"With the tab"** means a page came up because you opened its tab, not because you picked it.
- **Athena** counts when you click it to start it or to talk.
- Counting began when you installed this version. It uses no AI, and the numbers stay on this PC.

## Choose an AI

**Systems, AI provider.** Keys are locked with Windows and never shown again.

- **Google Gemini** has a free tier and can also listen to your voice. Google's terms say you must be 18 or older to use the API, and text sent on the free tier may be read by people at Google and used to improve its products. Decide this with a parent.
- **Anthropic, OpenAI, OpenRouter** cost money per use and have their own age rules.
- **Ollama** runs on your PC and sends nothing out. It needs a model on the PC and is slow without a graphics card. To use it only now and then, see [Offline mode](#offline-mode).

Without an AI, the lists, planner, reminders, Canvas link, email and phone sync still work. Chat, research summaries and drafts do not.

## Offline mode

With offline mode, a model on this PC does the thinking, in place of Gemini or any other AI on the internet. It works with and without internet, it is free, and what you ask stays on the PC.

**Set it up once, while you have internet:**

1. Open **Systems, Offline mode** and press **Open the Ollama page**. Ollama is the free program that runs the model. Download it there, run its installer, and press **Check again** in Golem.
2. Press **Get it** on a model. The button says how big it is. You can keep using Golem, stop the download, and carry on later from the same place.
3. Close big apps and browser tabs you do not need. The model has to fit in the memory that is free, and the page says whether it does.

**Switch it on and off** on that page, or with the button at the top that says **Online** or **Offline**. One press switches. While it switches it says what it is doing, and another press stops it. If it cannot switch, it stays online and tells you why, with the step that fixes it. Under each answer you see which model wrote it, and whether it was on this PC or over the internet. When the internet drops, Golem offers to switch.

**What changes:** everything that needs an AI asks the model on this PC: chats, your agents, projects, the Round Table, the Crew, reading pictures in Notes, and work in the background. One model answers one thing at a time, and you go first. When you have both models, the quick one answers most things, and the bigger one takes algebra, languages, writing, projects, creations and pictures while there is memory for it. Projects take much longer than online. A small model is good at your day, your tasks, notes and explaining things. It makes more mistakes than Gemini with long or tricky work, so check what matters.

**Works without internet:** chats, School, Planner, reminders, your iPhone's Messages, Knowledge, memory, creations, projects, Notes, and dictation and reading aloud. **Shows what was saved:** email, calendar and Canvas from the last sync. **Needs internet:** new email and sending, changes to Google Calendar, fresh Canvas news, web search, Research, the Browser, texts, video calls, Supermemory, Hermes, Eshu and updates. If you do have internet, those that are no AI keep working in offline mode.

**Not in offline mode:** the live voice call with High John, because it runs on Gemini. Press the microphone in a chat instead. High John's answers to your texts run online too, so in offline mode Golem does not look things up for them. The Studio's photos, videos and 3D models need a longer plan than a small model writes well, so make those online. Athena is an app of its own with its own Gemini key, and this switch does not change it.

## What Golem may do

**Systems, Permissions** has one level per area. Everything starts at "read" or lower.

- Changes to your own lists can be undone from the message or the activity log.
- An email that Golem or an agent wrote, removing an event and anything else that cannot be taken back always asks, and shows exactly what will happen. No setting turns that off. An email that you wrote yourself goes out when you press Send, after a few seconds in which you can take it back.
- After Golem has read outside text, such as a web page or an email, it asks before any change.
- **Pause Golem** stops all of it at once.
- The **Activity log** shows what happened, when and why.

## Connect Google and your email

You do every sign-in yourself, on Google's own page. Never give Golem, or anyone helping you, your password or a code.

1. In Golem open **Skills and plugins** and press **Connect** at Google Calendar, Gmail or Google Drive. For Calendar, choose **Sign in with Google**, or see below for the ways without a sign-in.
2. The first time, Golem shows **Set up Google once**. Press **Open the page** and sign in there with the Google account you want Golem to use.
3. Follow that page. It makes a free project, switches on what Golem needs and makes a "client" of the type **Desktop app**. Call it Golem.
4. Copy the **Client ID** and the **Client secret** into the two boxes in Golem and press **Save**.
5. Tick what Golem may see, press **Open Google**, and allow it in your browser.
6. For the Email section, do this for each of your accounts in **Systems, Accounts, My own account**. Leave **Labels and read marks** ticked, or Golem cannot star, archive, delete or move email.

Good to know: the details work for the account that made them. For a second account, such as a mailbox of Golem's own, go to **Systems, Accounts**, press **Replace** and repeat the steps signed in to that account. The first one keeps working. A school account may not allow this; the school decides. If Google's one-page setup does not open for you, the longer way still works: make a project in the [Google Cloud console](https://console.cloud.google.com/), switch on the [Gmail API](https://console.cloud.google.com/apis/library/gmail.googleapis.com) and the [Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com), choose **External** in [Google Auth Platform](https://console.cloud.google.com/auth/overview) and add your address as a test user, then make a **Desktop app** client under [Clients](https://console.cloud.google.com/auth/clients). Made that way, Google ends each sign-in after 7 days.

Google has no permission for drafts alone: "Save drafts" also covers sending, but Golem asks you every time before anything is sent.

### Google Calendar without a sign-in

Golem can only read calendars this way. They show on the **Calendar** page too. **Skills and plugins, Google Calendar, Connect**, or **Systems, Accounts**.

- **Your own private calendars: the secret link.** On a computer, open [Google Calendar's settings](https://calendar.google.com/calendar/u/0/r/settings), choose the calendar on the left, scroll to **Integrate calendar** and copy **Secret address in iCal format**. Paste it in Golem. Do this once for each calendar. Anyone with the link can read the calendar; **Reset** next to it in Google makes the old link useless. School and work accounts may hide it.
- **Public calendars: an API key.** Google only opens public calendars to a key. Switch on the [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com), make an API key under [Credentials](https://console.cloud.google.com/apis/credentials), limit it to the Google Calendar API, and paste it in Golem. Then add the calendar's ID. Do not make a private calendar public just for this: everybody could then read it.

## Connect AgentMail

AgentMail gives an assistant its own email address, like `golem@agentmail.to`.

1. Open <https://console.agentmail.to> and sign in.
2. Choose **API Keys** on the left, then **Create New API Key**. Call it Golem.
3. Copy the key straight away. AgentMail shows it only once. It starts with `am_`.
4. In Golem open **Systems**, **Accounts**, press **Connect AgentMail**, paste the key and press **Connect**.

Your inboxes are now in **Email** on the left, and new email is in the one inbox with all the rest. A key made for one inbox opens only that inbox. Never paste a key in a chat.

- **Manage AgentMail** in the Email list: new inbox, name, signature, who can write to it, switch off, delete. Deleting an inbox also deletes its email in AgentMail, so you type its address first.
- **Send later:** write an email from an AgentMail inbox, press **Send**, then **Send later**. AgentMail sends it, also when your PC is off. To stop it, delete it under **Drafts**.
- Domains, forwarding rules, smart labels, webhooks and your plan stay on AgentMail's own website.

## Connect Supermemory

Supermemory gives Golem a memory that learns. It keeps Golem's memory and knowledge, works out lasting facts about you, and finds the right ones for each answer.

1. Make an API key at <https://console.supermemory.ai>.
2. In Golem open **Tools**, **Knowledge**, **Supermemory** and press **Connect Supermemory**. You can also use **Systems**, **Keys and sign-ins**.
3. Choose what goes there, paste the key and press **Connect**.

What leaves your PC, if switched on: your memories, everything in Knowledge that is not marked Private, and what you type in chats. What stays: private chats and items, Golem's answers, long pasted texts, email, calendar, grades, tasks, passwords and keys. Your question is also sent, to find what fits it.

- Your PC keeps the full copy. If Supermemory is down or this month's free credit is used up, Golem uses that copy.
- **What it knows about you** shows what it worked out. Forget what is wrong. Golem treats these facts as not confirmed.
- Delete or change something in Golem and it is deleted or changed there too.
- On a new PC, connect with the same account and press **Bring back**.
- Supermemory's terms ask for an age of 18 or older. Ask a parent if you are not.

## Skills

A skill teaches Golem and your agents how to do one thing your way. Skill files made for Claude work in Golem, with Gemini, GitHub Copilot or offline mode.

**Add one.** Open **Systems, Skills and plugins, Skills** and press **Add a skill**:

- **A file or zip**: a `.skill`, `.zip` or `SKILL.md` file. You can also drop it on the page. From the Claude app you get one like this: **Customize, Skills**, open the skill, then **Download** in its menu.
- **A folder**: the folder with `SKILL.md` in it, or one with several skills.
- **From Claude Code on this PC**: tick the ones you want. Golem takes a copy.

Golem first shows what the skill does, what works here and what does not. Press **Add**.

**Use it.** Just ask, and the agent opens the skill that fits. Or type **/** and its name. Each skill has a switch, and its page shows its instructions and files. **Remove skill** deletes it from Golem.

**Scripts.** Some skills bring Python or JavaScript. Golem runs it in a sealed room without internet, without your files and without other programs, and asks you every time. Files a script makes show in the chat, and later under **Files for skills** and **Creations**. To give a skill a file of yours, press **+** in the message box, then **Add a file for a skill**.

| Kind of skill | In Golem |
| --- | --- |
| Instructions, checklists, writing styles, templates | Works |
| Python or JavaScript that makes or reads files | Works after your yes. The first time, some Python packages are fetched from the internet |
| Scripts that need the internet or start other programs, such as LibreOffice or ffmpeg | Those steps do not work |
| Shell scripts, hooks and commands that start by themselves | Left out |
| Steps in Claude's browser or Claude's own connections | The agent prepares them. You do them, or use the Computer tab or a plugin |

- How well a skill is followed depends on your AI. A small model on your PC can lose its way in a long one.
- Some skills say in their licence that they are only for use with Claude. Golem shows you that.
- Only add skills from people you trust.

## Plugins

A plugin is one package with **skills** (instructions Golem follows), **commands** (skills you start by hand) and **connections** (apps you sign in to). It is the same format Claude uses. Claude's own sign-ins cannot be copied, so you sign in once per app in Golem.

**Connect an app.** Open **Skills and plugins, Discover** and press **Connect**. Your browser opens that app's own page. Sign in, allow Golem, and ask in a chat, for example "What is on my Notion list?"

**Install a plugin.** Press **Upload plugin** and choose a `.zip`, `.plugin`, `.skill` or `SKILL.md` file. Or open one of the libraries under **Discover**, or add a public GitHub library of your own. Golem shows what is inside first. After installing, press **Sign in** next to each connection.

**Make a plugin.** Press **Create plugin**, say what it should do and press **Write it for me**, or fill it in yourself. **Save as file** gives you a copy to keep or share. Sign-ins are never in it. To change a plugin somebody else made, press **Copy and change**.

**Use it.** Just ask, and Golem opens the skill that fits. Or type **/** in a chat and pick one.

- Tools that only read are allowed. Tools that change something ask you every time, and you see exactly what will happen. Open a plugin to change this for each tool, switch it off or remove it.
- Golem does not run programs that come with a plugin: hooks and local servers. It tells you when a plugin has them. Scripts of skills run only in the sealed room, after your yes.
- Only install plugins from people you trust. After reading somebody else's skill, Golem asks before it changes anything.
- **Public list** and **Add by address** reach any remote MCP service. Nobody has checked those, so every tool asks first.
- GitHub needs a key you make there. Golem links to the page. Never paste a key in a chat.
- What a plugin answers is read by your AI provider, like the rest of the chat.
- Slack, Zoom, Dropbox, Box, Figma, Gamma, Calendly and Asana only let in apps they have approved, so Golem cannot connect to them.
- **Google** needs a short setup the first time, because Google only lets checked apps offer a one-press sign-in. For Calendar you can choose **Through Zapier** instead: only sign-ins, but your events pass through Zapier.

## Connect Canvas

- **Let the agents look (shows the most, and what Golem uses):** open **School, Canvas**. Type the address of your school's Canvas, such as yourschool.instructure.com, and press **Sign in to Canvas**. The school's own sign-in page opens in Golem's Browser. Sign in there as always. If you are signed in to Canvas in Golem's Browser already, that counts and no page opens. With a calendar link saved you can also just open Canvas in the **Browser** tab and sign in there. After that the agents start by themselves, and everything in Golem takes its due dates from there.
- **Calendar link (works at most schools):** in Canvas open Calendar, press **Calendar Feed**, copy the link, and paste it in **Systems, Accounts, Canvas**. Golem then knows assignments and due dates.
- **Canvas emails:** if your Canvas emails arrive in a mailbox that is connected, Golem reads new, changed and graded assignments from them.
- **Access token:** only if your school allows it (Canvas, Account, Settings, New access token). Many schools have switched this off. Canvas ends a student's token after about 30 days; Golem tells you a few days before. You can keep the calendar link next to it.

Golem only reads. It cannot hand in work, post or message a teacher.

**Which way counts:** once you signed in to Canvas in Golem, only the browser. School, the Calendar page, briefings, checks, High John and all agents read the same list, and the agents keep it up to date: every hour, right before work is due, and when somebody asks and the last look is more than half an hour ago. Your calendar link and token stay saved but are not used. Before that first sign-in they go on as before.

**Go back:** open **Systems, Accounts**, and next to **Where due dates come from** press **Use my link instead**. The same button brings the browser back.

**How old is a date?** The page of an assignment and an event in the calendar say when it was read. While Canvas is signed out, School says on top from when they are, and a date that is older than the others says so itself.

### The agents in Canvas

- **What they read:** classes, assignments, due times, what is turned in, marks, teacher comments, rubrics, files and announcements. They look every hour while Golem runs, and again right before something is due. This uses no AI.
- **Watch them:** **School, Canvas** shows what each agent has open. Click one to see it large. **Read now** starts a round, **Stop** ends it. Switch a class off to leave it out.
- **Ask them:** "Tutor bot, what is in this week's algebra module?" Any Apollo agent can open a class page or a file. What it reads then goes to your AI, like the rest of the chat.
- **They change nothing:** Golem blocks everything a page tries to send while an agent has it open.
- **Canvas sees it as you:** pages they open count as opened by you, also in what teachers can see. An announcement can show as read. Some schools have rules about programs in Canvas, so ask if you are not sure.
- **Signing in again:** Canvas ends a sign-in after a while, and often when Golem was closed completely. Golem tells you, and one click opens the page. Until then no new due dates come in, because the calendar link is not used any more. Keep Golem running in the tray to be asked less.
- **Google says no:** if your school signs in with Google, Google may refuse a sign-in inside another app. Golem does not go round that. It says so, and your calendar link gives the due dates again, right away. Or use another way your school offers.
- **A class without marks:** your school can hide the Grades page of a class. The agents then open each assignment close to its due time.
- **Leave:** in the menu at the top right, **Sign out of Canvas** or **Stop using this**.

## Is it turned in?

- 90 minutes before your quiet hours Golem looks at everything due that night or before 10 AM. One hour before something is due it looks again. It only speaks when something is missing.
- **With the agents in Canvas, or an access token,** it reads Canvas right before it speaks. Work you ticked off is checked too.
- **Without** it asks you. Press **Turned in** or **Not yet**. After Not yet it asks once more.
- "I could not check" means that Canvas did not answer. Look in Canvas yourself then.
- Work on paper is left out. Work that goes through another site is asked about, because Canvas may not know.
- Golem has to be running. **School** offers to start it with Windows.
- For work due before school ends it may speak during school. It never speaks in your sleep hours.

## How far are you?

1. Open **School** and press **Rubric** or **Progress** next to an assignment. Pick **Not started**, **Started**, **Half done**, **Almost done** or **Finished**. You can also tell Golem "I'm half done with my essay".
2. Press **Set targets** to say how far you want to be by when. Golem suggests days, and asks you at each one unless you are already there.
3. Do you write in Google Docs? Connect **Google Docs** in **Skills and plugins** with **Read files**, then link the document here. Golem reads how long it is, without AI. Some school accounts do not allow this.
4. **Let GradeBot check it before it is due** is off. With it on, the document goes to your AI right before the due time, and you hear which part of the rubric is missing.

In the evening before and one hour before, Golem looks whether it is turned in. When it is not, you hear where it stands: not finished, which parts are not there yet, or ready to turn in. It never turns anything in.

## Check your work against the rubric

1. Open **School** and press **Rubric** next to an assignment. When the agents can look in Canvas, RubricChaser has kept the rubric since your teacher posted it.
2. No rubric there? Press **Paste the rubric** and copy it from the handout or document, one part on each line.
3. Paste your work, or press **File or photo** for Word, PDF, text or up to four photos. From a Google Doc, select everything, copy it and paste it.
4. Press **Check it**. GradeBot goes through the rubric line by line and says **Meets**, **Not yet** or **Cannot tell**, with a reason and a hint.
5. Fix something and press **Check again**.

**While you work:** in the **Browser** tab, open your draft, press **Ask** and pick **GradeBot**. Golem guesses the assignment; pick another one if it is wrong. Press **Grade this**. It looks at what you selected, or else your whole Google Doc or the text in the editor. If Google does not let it have the document, it gets a picture of what shows, so scroll to the part you want checked. A rubric on a page becomes the rubric when you select it and press **Use what I selected as the rubric**.

GradeBot never names a grade and never writes the work for you. It can be wrong, and your teacher decides. Try it once on something that is already graded, to see how close it comes. In its locker you can give it a stronger AI.

## Computer

Open **Computer**, say what you want, and read the plan. Nothing is looked at or clicked before you press **Start**. A bar and a frame show when Golem is working. It stops when you press Stop, press Ctrl + Alt + S, or move the mouse yourself. Golem refuses terminals, password managers and Windows security windows. Pictures of the screen go to your chosen AI while a session runs, and are not saved.

## Voice

Hold Ctrl + Shift + Space, or press the microphone. The light is on whenever the microphone is. If Golem does not hear you, open **Systems, Voice** and press **Test the microphone**: it shows which one Golem uses, whether any sound comes in, and the exact error if it does not open. "Hey Golem" is experimental and off.

## Automations

Pick a ready-made one or build your own from blocks. **Test** runs it with sample data and changes nothing. A new automation stays off until you switch it on. Every run is kept with what came in and what came out.

## Phone

**Systems, Phone.** It is off until you switch it on.

1. Switch on **Phone access** and choose **Your own relay**.
2. Make a free [Cloudflare account](https://dash.cloudflare.com/sign-up). No card is needed.
3. On [API Tokens](https://dash.cloudflare.com/profile/api-tokens) create a token from the template **Edit Cloudflare Workers**, and paste it into Golem. It is used once and not saved. You can delete it afterwards.
4. Press **Connect a phone** and scan the picture. On an iPhone, first tap **Share, Add to Home Screen**, open Golem from there, and type the code.
5. Check that both screens show the same number and press **Allow**. Tick what this phone may see.
6. In the phone app open **Settings** and switch on alerts.

It needs iOS 16.4 or newer, or a current Chrome on Android. The PC has to be on with Golem running. When it is not, the phone shows its last copy and sends your changes later. Lost the phone? Press **Disconnect** on the PC. It stops at once.

"Home Wi-Fi only" needs no account. It works only at home, has no alerts, and Windows Firewall will probably block it on a PC without administrator rights.

## Backups

- Golem makes a locked backup every day and before big changes. These open only on this PC, in your Windows account.
- **Systems, Backups, Export** makes a file with your own passphrase that opens anywhere. Do this now and then and keep it on a USB stick. If Windows is reinstalled, this file is the only way back. Nobody can recover a forgotten passphrase.
- **A new computer:** export on the old one, install Golem on the new one, and press **Restore from a file** in **Systems, Backups** there. Then add your keys and sign in again.
- Backups never hold account sign-ins, API keys or phone keys. You add those again.
- Backups never hold account sign-ins, API keys, phone keys, the passwords for websites or the list of people. You add those again.

## When something is wrong

| What you see | What to do |
| --- | --- |
| "Golem cannot unlock its data" | Your Windows account changed. Choose "Put it aside and start fresh", then restore an exported backup. Nothing is deleted. |
| Google says "Access blocked: Golem has not completed the Google verification process" | Your Google project is in testing mode. Open its [Audience page](https://console.cloud.google.com/auth/audience), press **Add users** under **Test users** and add the address you sign in with. Then connect again. |
| A Google account or plugin says "Sign in again" | Press it and sign in. If Google does this every week, press **Replace** under Google app details in Systems, Accounts and make new ones. |
| The phone says it is not connected | Check that the PC is awake and Golem is open. |
| You want Golem 2.2 back | See [CHANGELOG.md](CHANGELOG.md#going-back). |
| You want Golem gone | Windows Settings, Apps, Golem, Uninstall. Your data stays in `%APPDATA%\golem-desktop`. Delete that folder to remove it too. |

## When Golem speaks up

Golem stays quiet unless something matters. Each piece of news gets a score from plain rules on your PC: how much it matters, how soon, whether it is new, and whether you can do something about it. The AI has no say in that.

- **Morning briefing** at 6:00, or 5:55 when your calendar starts with shooting: the top thing, what needs you, today, and what changed. Press the thumb for useful, the bell for noise, the tick when it is settled.
- **Check-ins** at 3:30, 6:00 and 8:00 PM on school days. One message at most, usually none.
- **Quiet times**: 9 PM to 6 AM, school, and the times you add yourself, such as a weekly training. Change them in **Systems**, **Quiet times and alerts**. Four messages a day is the limit.
- **Conflicts**: things that overlap, too little time to get there, work due right after a late game, three things due on one day.
- **Open loops**: tell Golem what you will do. If nothing happens it asks once: push it or drop it.
- **Watches**: "tell me when my essay is graded". Golem tells you once and stops.

**Automations**, **What it noticed** shows what is waiting and why Golem did or did not speak up.
