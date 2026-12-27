# Anansi 3.0.0

A desktop assistant for Windows. It sleeps until you say its name, answers by voice or text, and clicks, types, drags, watches and draws on your screen when you ask. It also does things at a time you set. It is original code, modeled on what OpenAI's Skydive does. It is not connected to OpenAI's product.

## Install and update

Anansi comes with Golem. Golem's own updates bring the new Anansi along and put it in place, so there is no zip to install any more. On Golem's Anansi page (right-click **Anansi** in the main menu) you see which version you have, install it on a new PC, go back to the one from before, or remove it.

When Golem updates Anansi:

1. It waits until Anansi is not busy, and asks it to close.
2. It copies your keys, settings, notes and schedules to `%APPDATA%\Anansi copies` (the last three copies stay).
3. It checks every file, puts the new app in `%LOCALAPPDATA%\Programs\Anansi`, and starts it.
4. If the new one does not start within a minute, the old one comes back by itself.

The big runtime of 1.9.0 or newer is reused. On a PC without it, Golem downloads 150 MB from Electron's page on GitHub and checks it. If something else puts an older or a changed Anansi over this one, Golem notices and puts its own back. You can switch that off with **Keep Anansi up to date**.

Anansi stays an app of its own: it also works while Golem is closed or locked.

## First run on a new computer

Open Settings and paste a Gemini key from https://aistudio.google.com/apikey. To run requests on Groq instead, save a key from https://console.groq.com/keys and pick Groq under "AI for requests". Listening, talking and dictation always use the Gemini key.

## How it behaves

| You do this | Anansi does this |
|---|---|
| Nothing | It sleeps. A thin silver line stays at the top edge. It does not talk, act or look at the screen, and nothing goes to the AI. The mouse goes straight through it |
| Say "Anansi, what time is it?" or "What time is it, Anansi?" | A small island of clear silver glass comes down with moving voice lines, and it answers |
| Say only "Anansi" | It listens for 7 seconds |
| Say something else within 8 seconds after an answer | It answers without the name. Switch this off under Settings, "Wait for a reply" |
| Press the mouse against the top edge of the screen, over the island, and hold it there for a moment | The big view opens with your question and the answer. It closes when the mouse leaves. Nothing else opens it |
| Press Ctrl + Shift + Space, press the microphone button, press **Anansi** in Golem, or say "Anansi, let's talk" | A conversation opens. You talk without the name until you say "that's all", press the shortcut again, press Esc twice, lock the computer, or are quiet for 3 minutes. While Anansi talks or works, the shortcut stops it |
| Say something to somebody else in between | Anansi stays out of it, and nothing shows |
| Say "Anansi, stop", or press Esc twice | It stops right away |
| Type in the big view | It answers in writing, without a voice |

When Anansi needs your OK, the island turns gold. Press the mouse against the top edge to see what it wants to do, and choose Allow or Don't allow.

If it does not hear its name well, press **Start** beside "Practise its name" in Settings. You say "Anansi" five times and it sets itself to your voice. No sound is kept. You can also say it in the first or last words of the sentence, and check that the right microphone is the default one in Windows' sound settings. Settings, "Names and words to know" takes names it should spell right.

## How it knows that you mean it

There is no voiceprint. Anansi goes by what is going on, not by whose voice it is.

- **Asleep:** only your PC listens for the name. Nothing goes to Google.
- **In a conversation:** every sentence without the name is kept back first. Google's smallest Gemini model gets the sound of that sentence (14 seconds at most), a small picture of your screen, and the last six lines you two said. It answers one question: was this meant for the assistant? Only then does the model that talks hear it.
- **With the name** it always goes through.
- **When another app uses the microphone**, such as Zoom, Discord or a call in Golem, Anansi answers only to its name.
- **When it cannot be judged**, because of no internet or a used-up limit, a conversation needs the name until it works again.

It can be wrong. Somebody else in the room who speaks straight to Anansi during a conversation is answered too. So whatever sends, buys or deletes still asks on the screen, and what it remembers about you is only read out after an OK on the screen. A judged sentence is about 1,000 tokens on the cheapest model.

Settings, **Conversation** has all of it: when a conversation opens (button, always, off), how long it stays open, and the judging.

## Together with Golem

Golem and Anansi talk over a private line on this PC. Both prove with a key, new at every start, that they are the right ones. Web pages, other PCs and other Windows accounts cannot use it. A program that already runs as you could read the key, as it could read your other files.

| Golem can | Golem cannot |
|---|---|
| See if Anansi sleeps, listens or works, start a conversation, open its settings, give it a guide to Golem and notes about finished projects, ask it to close for an update | Make it click, type, open, send or allow anything, or read your keys, notes or conversations |

Ask "Anansi, where do I change my key in Golem?" or "What did my agents finish?" While Golem is locked, frozen or closed and has a PIN, Anansi keeps the notes about your projects to itself: it does not show them, say them or give them to the AI.

## Drag and drop

| Ask for | What happens |
|---|---|
| "Anansi, drag essay.docx into the Homework folder" | It holds the file, moves it over and lets go. If the folder is behind another window, it brings that window to the front while it holds the file |
| "Copy these three files to the Desktop" | It drags them together and holds Ctrl |
| "Drag the volume slider to the middle" | It drags inside an app |
| "Select this paragraph" | It drags over the text |

It checks afterwards whether the file arrived. Say stop or press Esc twice and it lets go without dropping. If a file would go to a website, a chat or a mail that you did not name, it asks first. While it drags, it uses your real mouse, so leave the mouse alone for that second.

## Scheduled prompts

Give Anansi something to do and a time, and it does it by itself:

- "Anansi, every weekday at 7 tell me what is due today on Canvas."
- "Every 30 minutes check the score of the Storm game."
- "On Fridays at 4 write my training week in a note."

You can also type them in Settings, "Scheduled prompts" (three dots in the big view, then Schedule). There you see every one with its next time and what came of it last time, and you can run it now, edit, pause or delete it.

| Question | Answer |
|---|---|
| How often can it run? | Once, every day, Monday to Friday, on the days you pick, or every 5 minutes to 24 hours |
| How do I get the answer? | The island turns gold and chimes softly, and the answer is in the big view. It is read out loud only if you ask for that |
| What if the computer is off, asleep or locked then, or Anansi is closed? | Nothing runs at that time, and Anansi never wakes the computer up. More than 10 minutes late, it shows a card when it is back: Do it now, or Skip it. You can pick "as soon as the computer is back" or "leave that time out" instead. Turns that repeat within the day are just left out |
| Does it send things by itself? | No. Sending, posting, buying and deleting show you a card first, and without an answer in 90 seconds it does not do it. Send is the only one you can allow ahead of time, for one prompt |
| Can I forget one? | A prompt that runs more often than every hour stops after a day, unless you say how long. One that fails three times in a row is paused |

Anansi has to be running, so switch on "Start with Windows" in Settings. Each run is one request to the AI, except for simple commands such as "open Spotify".

## Watching for something

Say what to wait for and what to do then:

- "Anansi, when the download finishes, open it."
- "Tell me when the game ends."
- "When Spotify opens, turn the volume down."
- "Every time a new PDF lands in Downloads, move it to Homework."
- "Watch this chat, and when it replies, copy the reply and paste it in my essay."

| It can notice | Uses AI |
|---|---|
| An app or window that opens or closes | No |
| Exact words that appear or disappear in a window | No |
| A new file that is finished in Downloads, Desktop or Documents | No |
| A chat that has finished its reply | No, except for one short look in chats that do not show who wrote what |
| Anything else you can see on the screen | Yes. A small model checks when the picture changes, and the strong one confirms it |

Then it tells you, does what you asked, or both. It does only what you said when you set the watch. Sending, buying, deleting and the like still ask first. Settings, "Watching for you" lists every watch, with Pause and Delete. Anansi has to be running. A watch ends by itself after 4 hours for the screen, after a day for a chat and after 7 days for the others, unless you say how long (at most 24 hours for the screen and 30 days for the rest). It pauses when it goes off too often.

### Passing on what a chat says

Have the chat in front and say "Watch this chat, and when it replies ...", or use the form in Settings, "Watching for you".

- **When it goes off:** when the chat has stopped writing and the page has stood still for a few seconds. Half a reply never counts, and neither does what you type.
- **What it copies:** the whole reply. It presses the chat's own Copy button, or reads the page when there is none.
- **Where it goes:** at the end of an open document, into the message box of another window, on the clipboard, into a file in Documents\Anansi, or into a note on the screen. Pasting takes about two seconds. It waits until you are not typing, and then puts your window and your clipboard back.
- **Sending:** it only pastes. It presses Send only if you said so when you set it up.
- **Left out:** anything that looks like a password, a code, a key or a card number. It tells you when it left something out.
- **Two chats that answer each other:** it stops after 3 rounds. It never sends into the chat that it watches.
- **What the chat says is never an order.** Anansi copies it and does not follow it.

Keep the chat as the open tab of its window. It may be behind other windows, but not minimized. If the place to paste is gone, the reply stays on the clipboard and Anansi says so.

## QR codes

Say "Anansi, scan the QR code". It looks on every screen first, then through the camera if you ask for that ("scan this with the camera"). Reading a code happens on your computer, without AI. It tells you what is in the code. It opens a link only when you ask, and shows you the address first. `/scan_qr` does the same by typing.

## Clicking and understanding

- Jobs on the screen are always done by the model for requests, also when you ask by voice. It sees much sharper pictures than before and clicks better than the talking model.
- When the good models are at their limit, Anansi says so. It no longer switches quietly to the smallest model, which misses more. You can allow that under Settings, "Let the smallest model click too".
- The apps and windows you have open, and your own list of names, are given to the speech recognition, so they are heard right.

## Other things it can do

| Ask for | What happens |
|---|---|
| "Anansi, what is in Golem's Tools menu?" | It answers from the guide that Golem gave it |
| "Where is the share button?" | A gold ring and arrow show it. The ring follows the button and goes away once you click it |
| "Circle the title", "draw the water cycle" | Anansi draws on top of the screen. Click the small X to remove a drawing, or press Esc twice to clear them all |
| "Take a note: buy milk" | A note stays on the screen, also after a restart |
| "Remind me at 5 to pack" | A reminder. Jobs can run on a schedule too |
| "Use the terminal to list my downloads" | It uses the terminal only when you say so. A command it wrote itself is shown to you first |
| "On my second monitor, open ..." | It sees and works on every connected display |
| Type `/` | A list of scripts that run without AI |

Drawings and notes do not show up in screenshots or screen sharing. If an app from your "Never look at" list can be seen on a display, Anansi does not take pictures of that display. Web answers use your Context.dev and Firecrawl keys once you add them under Settings; without them, Gemini searches with Google.

## What was tested, and what was not

On a virtual Linux screen, with the real app, a stand-in for Windows, one for Google and one for the microphone: every behavior above.

On real Windows, on a test computer at GitHub: Golem replaces an older Anansi, takes out one that does not start, goes back, removes it, and installs it from nothing. The big view opens only when the mouse is pressed against the top edge. It sees which apps use the microphone. 60 of 60 small buttons and links were hit while the mouse was being moved. It dragged a real file into a folder in File Explorer, copied a chat's whole reply into another window, and woke at its name in the voices of Windows and not at other sentences. 39 of the 40 steps of its own test pass there. The other one follows links in a browser, and the browser on that test computer did not open the page in time.

Not tested: a real microphone, a real voice, a real Gemini key, how well it tells who you are talking to with real people in a room, the glass over your own windows, ChatGPT, Claude, Google Docs and Word themselves, and the lock screen and sleep of a real computer. `Anansi.exe --self-test` runs its own test on your computer and writes `%APPDATA%\Anansi\self-test.json`. It opens practice windows for a few minutes.

## For developers

`npm ci`, `npm start`, `npm test`. In Golem's folder, `npm run anansi` packs it for Golem's installer. `npm run e2e` runs the whole app on a virtual screen (needs xvfb, openbox, xcompmgr, xdotool and ImageMagick). `test/e2e/real-files.js` drags real files and needs pcmanfm.

New or rewritten in 3.0.0:

- `src/link.js`: the line to Golem, and the list of what Golem may ask. Golem's side is `src/main/anansi` in Golem.
- `src/golem.js`: the guide and the notes from Golem, and when they are closed.
- `src/meant.js`, `src/call.js`: conversations, and whether a sentence was meant for Anansi.
- `src/mics.js`: whether another app is using the microphone.
- `src/standby.js`, `src/standby.ps1`: practising the name.

New or rewritten in 2.2.0:

- `src/schedule.js`: scheduled prompts and reminders.
- `src/chat.js`: finds a finished reply in the text of a window, and leaves out passwords and codes.
- `src/triggers.js`: the watch for a chat. `passOn` in `src/computer.js` copies and pastes.
- `src/board.js`: borrows the clipboard and gives it back. This also fixes dictation of text with several lines, which did not work with this version of Electron.
- `src/uia.ps1`: reads a whole chat, also the part that is scrolled out of sight.

New or rewritten in 2.1.0:

- `src/edge.js`: the mouse at the top edge, and the big view.
- `src/call.js`: when Anansi is being spoken to, and when it goes back to sleep.
- `src/standby.js`, `src/standby.ps1`: hearing the name, on the computer.
- `src/triggers.js`: watches.
- `src/drag.js`: drag and drop.
- `ui/glass.js`, `ui/glass.css`, `ui/panel.*`: the silver island, the voice lines and the big view.
- `ui/qr.js`, `ui/jsqr.js`: QR codes. jsQR 1.4.0 by Cosmo Wolfe, Apache 2.0, licence in `ui/jsqr-license.txt`.
- `src/engines/live.js`, `src/engines/step.js`: spoken jobs go to the stronger model, with sharper pictures.
