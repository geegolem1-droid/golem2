using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.Linq;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace Golem.Phone
{
    // A small window to try the way to the iPhone's messages before Golem gets it. It saves nothing and has no internet. The log it copies has no names, numbers or texts.
    internal sealed class Check : Form
    {
        private static readonly Color Dark = Color.FromArgb(14, 13, 12), Plate = Color.FromArgb(27, 25, 23), Gold = Color.FromArgb(205, 170, 98), Light = Color.FromArgb(226, 222, 212), Dim = Color.FromArgb(150, 145, 134), Bad = Color.FromArgb(226, 122, 104), Good = Color.FromArgb(140, 190, 130);
        private readonly Session s; private readonly Guide guide; private readonly Button go, copy, send, over; private readonly Label title = new Label(), words = new Label(); private readonly FlowLayoutPanel steps = new FlowLayoutPanel(), latest = new FlowLayoutPanel(); private readonly TextBox to = new TextBox();
        private readonly Dictionary<string, Label> marks = new Dictionary<string, Label>(); private bool busy, came; private string step = ""; private readonly HashSet<string> known = new HashSet<string>(); private readonly System.Windows.Forms.Timer look = new System.Windows.Forms.Timer { Interval = 6000 };
        private static readonly string[][] Steps = { new[] { "bt", "Bluetooth is on" }, new[] { "phone", "Your iPhone is fully paired" }, new[] { "open", "It lets this PC see your messages" }, new[] { "list", "Recent messages can be listed" }, new[] { "read", "A whole message can be opened" }, new[] { "news", "New messages are reported at once" }, new[] { "notes", "Group names come through" }, new[] { "live", "A new text arrives here" } };
        [STAThread] private static void Main(string[] args) { Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false); Application.Run(new Check(args)); }
        private Check(string[] args)
        {
#if PRETEND
            s = new Session(new RadioPretend(args), Heard);
#else
            s = new Session(new RadioWindows(), Heard);
#endif
            guide = new Guide(s, (k, more) => Ui(() => Say(k, more)));
#if PRETEND
            guide.Patience = 1500; guide.Settle = 1500;
#endif
            Text = "iPhone Messages Check"; BackColor = Dark; ForeColor = Light; Font = new Font("Segoe UI", 10f); ClientSize = new Size(900, 660); MinimumSize = new Size(800, 620); StartPosition = FormStartPosition.CenterScreen; AutoScaleMode = AutoScaleMode.None;
            go = Press("Connect my iPhone", true); copy = Press("Copy log", false); send = Press("Send a test text", false); over = Press("Start over", false); send.Enabled = false; over.Visible = false; go.Height = 38; go.Font = new Font("Segoe UI Semibold", 10.5f);
            var top = new Panel { Dock = DockStyle.Top, Height = 246, Padding = new Padding(28, 22, 28, 0) }; title.Dock = DockStyle.Top; title.Height = 42; title.Font = new Font("Segoe UI Semibold", 17f); title.ForeColor = Light; title.UseMnemonic = false; words.Dock = DockStyle.Fill; words.Font = new Font("Segoe UI", 11.5f); words.ForeColor = Light; words.UseMnemonic = false;
            var row = new FlowLayoutPanel { Dock = DockStyle.Bottom, Height = 56, WrapContents = false, Padding = new Padding(0, 4, 0, 0) }; copy.Margin = over.Margin = new Padding(0, 4, 10, 0); row.Controls.AddRange(new Control[] { go, over, copy }); top.Controls.AddRange(new Control[] { words, title, row });
            var body = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 2, Padding = new Padding(20, 0, 20, 14) }; body.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 50)); body.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 50)); body.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
            foreach (var p in new[] { steps, latest }) { p.Dock = DockStyle.Fill; p.FlowDirection = FlowDirection.TopDown; p.WrapContents = false; p.AutoScroll = true; p.BackColor = Plate; p.Padding = new Padding(16, 12, 16, 12); } steps.Margin = new Padding(0, 0, 8, 0); latest.Margin = new Padding(8, 0, 0, 0); body.Controls.Add(steps, 0, 0); body.Controls.Add(latest, 1, 0);
            foreach (var x in Steps) { var l = Words("○  " + x[1], Dim); marks[x[0]] = l; steps.Controls.Add(l); } Head("Your latest texts show up here, only on this screen.");
            var bottom = new FlowLayoutPanel { Dock = DockStyle.Bottom, Height = 56, Padding = new Padding(20, 6, 20, 0), WrapContents = false }; to.Width = 230; to.BackColor = Plate; to.ForeColor = Light; to.BorderStyle = BorderStyle.FixedSingle; to.Margin = new Padding(0, 5, 10, 0); bottom.Controls.AddRange(new Control[] { new Label { Text = "Your own number, with +1:", AutoSize = true, ForeColor = Dim, Margin = new Padding(0, 8, 8, 0) }, to, send });
            Controls.AddRange(new Control[] { body, top, bottom }); go.Click += (_, e) => Go(); over.Click += (_, e) => { if (step == "pin") guide.Next(false); else guide.Afresh(); }; copy.Click += (_, e) => Copy(); send.Click += (_, e) => Send(); look.Tick += (_, e) => Look(); FormClosing += (_, e) => { look.Stop(); guide.Stop(); Task.Run(() => s.Dispose()).Wait(2000); };
            s.Say("iPhone Messages Check 1.1.0, Windows " + Environment.OSVersion.Version); Show("Connect your iPhone", "Keep the iPhone beside this PC, unlocked. Then press the button.\nIf it is only half paired, I remove it from this PC and pair it afresh with you.\nThis window tells you each tap, one at a time, and notices by itself when you have done it.", "Connect my iPhone");
        }
        private void Show(string head, string text, string button = "", string second = "") { title.Text = head; words.Text = text; go.Visible = button != ""; if (button != "") go.Text = button; over.Visible = second != ""; if (second != "") over.Text = second; }
        // Each step of the guide in words.
        private void Say(string k, string more)
        {
            step = k; switch (k)
            {
                case "nobt": Mark("bt", false); Show("This PC has no Bluetooth", "Golem needs it to reach your iPhone. A small Bluetooth adapter for a USB port adds it.", "Try again"); break;
                case "btoff": Mark("bt", false); Show("Switch Bluetooth on", "In Windows: Settings, Bluetooth & devices, Bluetooth On. I go on as soon as it is on."); break;
                case "phonelink": Show("Close Phone Link", "Microsoft's Phone Link is open, and an iPhone gives its messages to only one app at a time.\nYou can open it again whenever you like.", "Close Phone Link"); break;
                case "look": Mark("bt", true); Mark("phone", null); Show("Looking for your iPhone…", "This takes a few seconds."); break;
                case "forget": Mark("phone", null, "It was paired halfway. We do it again."); Show("On your iPhone: forget this PC", "1.  Open Settings, then Bluetooth.\n2.  Press the (i) beside " + more + ".\n3.  Press Forget This Device. If " + more + " is not in the list, that is fine.\n\nI have already removed the iPhone on this PC.", "Done"); break;
                case "tap": Mark("phone", null); Show("On your iPhone: tap " + more, "1.  Stay in Settings, Bluetooth. This PC shows up at the bottom, under Other Devices. It can take half a minute.\n2.  Tap " + more + ", then Pair.\n3.  If Windows asks in the corner of this screen, press it and say yes. If the iPhone asks about notifications, press Allow."); break;
                case "tap-more": Show("On your iPhone: tap " + more, "Not in the list yet? Turn Bluetooth on the iPhone off and on again.\nStill nothing: press the button below. While that Windows page is open, the iPhone can see this PC. Then tap " + more + " on the iPhone, not here.", "Open Windows' Bluetooth page"); break;
                case "half": Mark("phone", null, "Almost. Waiting for the second half."); Show("Nearly paired…", "Leave the iPhone unlocked. If it asks something, press Pair or Allow."); break;
                case "pin": Show("Is this the number on your iPhone?   " + more, "Press Pair on the iPhone, and Yes here, only if both show the same number.", "Yes, the same", "No"); break;
                case "switches": Mark("phone", true); Mark("open", null); Show("On your iPhone: turn on two switches", "1.  In Settings, Bluetooth, press the (i) beside " + more + ".\n2.  Turn on Show Message Notifications (it can also be called Show Notifications).\n3.  Turn on Share System Notifications.\n\nNot there? Go back, wait a minute and press the (i) again. I notice when they are on.", "", "Start over"); break;
                case "switches-more": Show("Still waiting for the switches", "They can take a few minutes. Go back and press the (i) beside " + more + " again. If " + more + " stands there twice, look in both.\n\nIf nothing comes, press Copy log and paste it to me in the chat. You can leave this window open.", "", "Start over"); break;
            }
        }
        private void Go()
        {
            if (step == "phonelink" || step == "forget" || step == "pin") { guide.Next(true); return; } if (step == "tap-more") { try { Process.Start("ms-settings:bluetooth"); } catch (Exception e) { s.Say(Session.Why(e)); } return; }
            if (busy) return; busy = true; came = false; look.Stop(); go.Visible = false; foreach (var x in Steps) { marks[x[0]].Text = "○  " + x[1]; marks[x[0]].ForeColor = Dim; }
            new Thread(() => { string id = null; try { id = guide.Run(); if (id != null) Try(id); } catch (Exception e) { s.Say("Stopped: " + Session.Why(e)); Ui(() => Show("Something went wrong", Session.Why(e) + "\nPress Copy log and paste it to me in the chat.", "Try again")); } busy = false; }) { IsBackground = true }.Start();
        }
        private Button Press(string t, bool main) { var b = new Button { Text = t, AutoSize = true, Height = 32, FlatStyle = FlatStyle.Flat, BackColor = main ? Gold : Plate, ForeColor = main ? Dark : Light, Margin = new Padding(0, 1, 10, 0), Padding = new Padding(8, 1, 8, 1), Cursor = Cursors.Hand }; b.FlatAppearance.BorderColor = main ? Gold : Color.FromArgb(70, 66, 58); return b; }
        private Label Words(string t, Color c) { return new Label { Text = t, AutoSize = true, MaximumSize = new Size(360, 0), ForeColor = c, Margin = new Padding(0, 4, 0, 6), UseMnemonic = false }; }
        private void Head(string t) { latest.Controls.Clear(); latest.Controls.Add(Words(t, Dim)); }
        private void Ui(Action a) { try { if (IsHandleCreated && !IsDisposed) BeginInvoke(a); } catch (InvalidOperationException) { /* closing */ } }
        private void Mark(string id, bool? ok, string more = "") { Ui(() => { var l = marks[id]; string t = Steps.First(x => x[0] == id)[1]; l.Text = (ok == null ? "…  " : ok.Value ? "✓  " : "✗  ") + t + (more == "" ? "" : "\n     " + more); l.ForeColor = ok == null ? Gold : ok.Value ? Good : Bad; }); }
        private void Try(string id)
        {
            step = "ready"; Mark("phone", true); Mark("open", true); Ui(() => Show("It works. Your iPhone is connected.", "Reading your latest messages…")); Mark("list", null); List<Row> rows = new List<Row>(); try { rows = s.List("inbox", 200, 0); foreach (var f in new[] { "sent", "outbox" }) try { s.List(f, 200, 0); } catch (ObexException e) { s.Say(f + ": " + e.Message); } Mark("list", rows.Count > 0, rows.Count > 0 ? rows.Count + " found" + Days(rows) : "The iPhone's list is empty right now. New texts can still arrive."); } catch (Exception e) { s.Say(Session.Why(e)); Mark("list", false, Session.Why(e)); }
            foreach (var r in rows) known.Add(r.Handle); Show(rows);
            if (rows.Count > 0) { Mark("read", null); try { var f = s.Read(rows[0].Handle); s.Say("Opened one: " + f.Text.Length + " letters, listed " + rows[0].Text.Length + ", kind " + f.Type + ", sender " + (f.From.Tel != "" ? "number" : f.From.Email != "" ? "email" : "missing")); Mark("read", f.Text.Length > 0); } catch (Exception e) { s.Say(Session.Why(e)); Mark("read", false, Session.Why(e)); } }
            Mark("news", null); for (int i = 0; i < 50 && !s.News; i++) Thread.Sleep(200); Mark("news", s.News, s.News ? "" : "It works without, only a few seconds later."); Notes(id);
            Mark("live", null, "Text yourself or ask a friend to text you now."); Ui(() => { Show("One last thing: a new text", "Have somebody text you now, in a group chat too if you can. It shows up on the right.\nThen press Copy log and paste it to me in the chat.", "", ""); send.Enabled = true; look.Start(); });
        }
        private void Notes(string id) { Mark("notes", null); try { s.StartNotes(id); Mark("notes", true, "Allow it on the iPhone if it asks."); } catch (Exception e) { s.Say("Notifications: " + Session.Why(e)); Mark("notes", false, "Only needed for the names of group chats."); } }
        private static string Days(List<Row> rows) { var d = rows.Select(r => When(r.At)).Where(x => x != null).Select(x => x.Value).ToList(); if (d.Count == 0) return ""; var n = (int)(DateTime.Now - d.Min()).TotalDays; return n == 0 ? ", all from the last day" : ", the oldest from " + n + (n == 1 ? " day" : " days") + " ago"; }
        private static DateTime? When(string at) { DateTime d; return at.Length >= 15 && DateTime.TryParseExact(at.Substring(0, 15), "yyyyMMdd'T'HHmmss", CultureInfo.InvariantCulture, DateTimeStyles.None, out d) ? d : (DateTime?)null; }
        private void Show(List<Row> rows) { Ui(() => { Head(rows.Count == 0 ? "No texts yet." : "Your latest texts, only on this screen:"); foreach (var r in rows.OrderByDescending(x => x.At, StringComparer.Ordinal).Take(8)) { var w = When(r.At); latest.Controls.Add(Words((r.Name != "" ? r.Name : r.Address) + (w == null ? "" : "   " + w.Value.ToString("MMM d, h:mm tt", CultureInfo.InvariantCulture)), Gold)); var t = Words(r.Text.Length > 140 ? r.Text.Substring(0, 140) + "…" : r.Text, Light); t.Margin = new Padding(0, 0, 0, 10); latest.Controls.Add(t); } }); }
        // News can be missing on some phones, so the list is also read again every few seconds.
        private void Look() { if (busy) return; busy = true; Task.Run(() => { try { var rows = s.List("inbox", 200, 0); var fresh = rows.Where(r => known.Add(r.Handle)).ToList(); if (fresh.Count > 0) { Live(); Show(rows); } } catch (Exception e) { s.Say("Looking again: " + Session.Why(e)); Ui(look.Stop); Mark("live", came, "The connection ended. Run it again."); } busy = false; }); }
        private void Live() { came = true; Mark("live", true, "Golem can use this."); Ui(() => Show("Everything works", "Press Copy log and paste it to me in the chat. Then Golem can have its Messages page.")); }
        private void Heard(string kind, Dictionary<string, object> d) { if (kind == "news" && (bool)d["on"]) Mark("news", true); else if (kind == "changed") { object t; if (d.TryGetValue("type", out t) && (string)t == "NewMessage") Ui(Look); } else if (kind == "note" && !(bool)d["old"]) { Mark("notes", true, (string)d["subtitle"] != "" ? "A group text named its group." : "A text's notification came through."); } }
        private void Send() { var n = new string(to.Text.Where(c => char.IsDigit(c) || c == '+').ToArray()); if (!MapClient.IsAddress(n)) { MessageBox.Show(this, "Type your own number with +1 in front.", Text); return; } send.Enabled = false; Task.Run(() => { try { s.Send(n, "Test from my PC"); Ui(() => Show("The iPhone took the text", "Look in Messages on your iPhone whether it went out.")); } catch (Exception e) { Ui(() => Show("The text was not sent", Session.Why(e))); } Ui(() => { send.Enabled = true; }); }); }
        private void Copy() { var b = new StringBuilder(); foreach (var x in Steps) b.AppendLine(marks[x[0]].Text.Replace("\n    ", ":")); b.AppendLine(); lock (s.Log) foreach (var l in s.Log) b.AppendLine(l); try { Clipboard.SetText(b.ToString()); copy.Text = "Copied"; } catch (Exception) { MessageBox.Show(this, "Windows did not let me copy. Try again.", Text); } }
    }
}
