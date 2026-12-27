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
        private readonly Session s; private readonly ComboBox phones = new ComboBox(); private readonly Button go, copy, send; private readonly FlowLayoutPanel steps = new FlowLayoutPanel(), latest = new FlowLayoutPanel(); private readonly TextBox to = new TextBox(); private readonly Label hint = new Label();
        private readonly Dictionary<string, Label> marks = new Dictionary<string, Label>(); private List<Device> found = new List<Device>(); private bool busy, came; private string told = "", paired = ""; private readonly HashSet<string> known = new HashSet<string>(); private readonly System.Windows.Forms.Timer look = new System.Windows.Forms.Timer { Interval = 6000 };
        private const string PhoneLink = "PhoneExperienceHost";
        private static readonly string[][] Steps = { new[] { "bt", "Bluetooth is on" }, new[] { "phone", "Your iPhone is paired with this PC" }, new[] { "open", "The iPhone lets this PC see its messages" }, new[] { "list", "Your recent messages can be listed" }, new[] { "read", "A whole message can be opened" }, new[] { "news", "The iPhone reports new messages by itself" }, new[] { "notes", "The iPhone shares its notifications (for group names)" }, new[] { "live", "A new text arrives here" } };
        [STAThread] private static void Main(string[] args) { Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false); Application.Run(new Check(args)); }
        private Check(string[] args)
        {
#if PRETEND
            s = new Session(new RadioPretend(args), Heard);
#else
            s = new Session(new RadioWindows(), Heard);
#endif
            Text = "iPhone Messages Check"; BackColor = Dark; ForeColor = Light; Font = new Font("Segoe UI", 10f); ClientSize = new Size(860, 640); MinimumSize = new Size(760, 600); StartPosition = FormStartPosition.CenterScreen; AutoScaleMode = AutoScaleMode.None;
            go = Press("Run the check", true); copy = Press("Copy log", false); send = Press("Send a test text", false); send.Enabled = false;
            var top = new FlowLayoutPanel { Dock = DockStyle.Top, Height = 58, Padding = new Padding(20, 14, 20, 0), WrapContents = false }; phones.DropDownStyle = ComboBoxStyle.DropDownList; phones.Width = 300; phones.BackColor = Plate; phones.ForeColor = Light; phones.FlatStyle = FlatStyle.Flat; phones.Margin = new Padding(0, 4, 10, 0); top.Controls.AddRange(new Control[] { phones, go, copy });
            hint.Dock = DockStyle.Top; hint.Height = 58; hint.Padding = new Padding(20, 4, 20, 0); hint.ForeColor = Dim; hint.Text = "Keep your iPhone near this PC and unlocked. Pick it, then press Run the check.";
            var body = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 2, Padding = new Padding(20, 0, 20, 14) }; body.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 50)); body.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 50)); body.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
            foreach (var p in new[] { steps, latest }) { p.Dock = DockStyle.Fill; p.FlowDirection = FlowDirection.TopDown; p.WrapContents = false; p.AutoScroll = true; p.BackColor = Plate; p.Padding = new Padding(16, 12, 16, 12); } steps.Margin = new Padding(0, 0, 8, 0); latest.Margin = new Padding(8, 0, 0, 0); body.Controls.Add(steps, 0, 0); body.Controls.Add(latest, 1, 0);
            foreach (var x in Steps) { var l = Words("○  " + x[1], Dim); marks[x[0]] = l; steps.Controls.Add(l); } Head("Your latest texts show up here, only on this screen.");
            var bottom = new FlowLayoutPanel { Dock = DockStyle.Bottom, Height = 60, Padding = new Padding(20, 8, 20, 0), WrapContents = false }; to.Width = 230; to.BackColor = Plate; to.ForeColor = Light; to.BorderStyle = BorderStyle.FixedSingle; to.Margin = new Padding(0, 5, 10, 0); bottom.Controls.AddRange(new Control[] { new Label { Text = "Your own number, with +1:", AutoSize = true, ForeColor = Dim, Margin = new Padding(0, 8, 8, 0) }, to, send });
            Controls.AddRange(new Control[] { body, hint, top, bottom }); go.Click += (_, e) => Run(); copy.Click += (_, e) => Copy(); send.Click += (_, e) => Send(); look.Tick += (_, e) => Look(); Shown += (_, e) => Find(); FormClosing += (_, e) => { look.Stop(); Task.Run(() => s.Dispose()).Wait(2000); };
            s.Say("iPhone Messages Check 1.0.0, Windows " + Environment.OSVersion.Version);
        }
        private Button Press(string t, bool main) { var b = new Button { Text = t, AutoSize = true, Height = 32, FlatStyle = FlatStyle.Flat, BackColor = main ? Gold : Plate, ForeColor = main ? Dark : Light, Margin = new Padding(0, 1, 10, 0), Padding = new Padding(8, 1, 8, 1), Cursor = Cursors.Hand }; b.FlatAppearance.BorderColor = main ? Gold : Color.FromArgb(70, 66, 58); return b; }
        private Label Words(string t, Color c) { return new Label { Text = t, AutoSize = true, MaximumSize = new Size(360, 0), ForeColor = c, Margin = new Padding(0, 4, 0, 6), UseMnemonic = false }; }
        private void Head(string t) { latest.Controls.Clear(); latest.Controls.Add(Words(t, Dim)); }
        private void Ui(Action a) { try { if (IsHandleCreated && !IsDisposed) BeginInvoke(a); } catch (InvalidOperationException) { /* closing */ } }
        private void Mark(string id, bool? ok, string more = "") { Ui(() => { var l = marks[id]; string t = Steps.First(x => x[0] == id)[1]; l.Text = (ok == null ? "…  " : ok.Value ? "✓  " : "✗  ") + t + (more == "" ? "" : "\n     " + more); l.ForeColor = ok == null ? Gold : ok.Value ? Good : Bad; }); }
        private void Hint(string t) { Ui(() => { hint.Text = t; }); }
        private void Find() { Task.Run(() => { try { var st = s.State; if (told != st) s.Say("Bluetooth: " + st); told = st; if (st == "on") s.Ready(); Mark("bt", st == "on", st == "on" ? "" : st == "off" ? "Switch it on in Windows, then open this again." : "This PC has no Bluetooth that Windows can use."); if (st != "on") return; found = s.Phones().OrderByDescending(p => p.IsPhone).ThenByDescending(p => p.Name.IndexOf("iphone", StringComparison.OrdinalIgnoreCase) >= 0).ToList(); string n = "Paired: " + found.Count + ", phones: " + found.Count(p => p.IsPhone); if (n != paired) s.Say(n); paired = n; Ui(() => { phones.Items.Clear(); foreach (var p in found) phones.Items.Add(p.Name); if (found.Count > 0) phones.SelectedIndex = 0; }); if (found.Any(p => p.IsPhone)) Mark("phone", true); else { Mark("phone", null, "Not yet. Pair it now, as READ ME says. I keep looking."); Thread.Sleep(5000); Ui(() => { if (!busy) Find(); }); } } catch (Exception e) { s.Say("Bluetooth: " + Session.Why(e)); Mark("bt", false, Session.Why(e)); } }); }
        private void Run()
        {
            if (busy) return; if (phones.SelectedIndex < 0) return; busy = true; go.Enabled = false; var p = found[phones.SelectedIndex]; came = false; look.Stop(); foreach (var x in Steps.Skip(2)) { marks[x[0]].Text = "○  " + x[1]; marks[x[0]].ForeColor = Dim; }
            if (Process.GetProcessesByName(PhoneLink).Length > 0) { s.Say("Phone Link is open."); if (MessageBox.Show(this, "Phone Link is open, and an iPhone gives its messages to only one app at a time.\n\nClose Phone Link for this check? You can open it again afterwards.", Text, MessageBoxButtons.YesNo) == DialogResult.Yes) { foreach (var x in Process.GetProcessesByName(PhoneLink)) try { x.Kill(); x.WaitForExit(4000); } catch (Exception e) { s.Say("Phone Link did not close: " + Session.Why(e)); } s.Say("Closed Phone Link."); Thread.Sleep(1000); } }
            Task.Run(() => { try { Try(p); } catch (Exception e) { s.Say("Stopped: " + Session.Why(e)); } busy = false; Ui(() => { go.Enabled = true; go.Text = "Run it again"; }); });
        }
        private void Try(Device p)
        {
            Mark("phone", true); Mark("open", null); Hint("Asking your iPhone. If it shows a question, allow it.");
            try { s.Connect(p.Id); } catch (Exception e) { s.Say("Connecting: " + Session.Why(e)); var o = e as ObexException; Mark("open", false, o != null && (o.Code == 0x43 || o.Code == 0x41) ? "On the iPhone: Settings, Bluetooth, the (i) next to this PC, turn on Show Message Notifications. Then run it again." : Session.Why(e)); Hint("Press Copy log and paste it to me in the chat."); Notes(p); return; }
            Mark("open", true); Mark("list", null); List<Row> rows = new List<Row>(); try { rows = s.List("inbox", 200, 0); foreach (var f in new[] { "sent", "outbox" }) try { s.List(f, 200, 0); } catch (ObexException e) { s.Say(f + ": " + e.Message); } Mark("list", rows.Count > 0, rows.Count > 0 ? rows.Count + " found" + Days(rows) : "The iPhone's list is empty right now. New texts can still arrive below."); } catch (Exception e) { s.Say(Session.Why(e)); Mark("list", false, Session.Why(e)); }
            foreach (var r in rows) known.Add(r.Handle); Show(rows);
            if (rows.Count > 0) { Mark("read", null); try { var f = s.Read(rows[0].Handle); s.Say("Opened one: " + f.Text.Length + " letters, listed " + rows[0].Text.Length + ", kind " + f.Type + ", sender " + (f.From.Tel != "" ? "number" : f.From.Email != "" ? "email" : "missing")); Mark("read", f.Text.Length > 0); } catch (Exception e) { s.Say(Session.Why(e)); Mark("read", false, Session.Why(e)); } }
            Mark("news", null); for (int i = 0; i < 50 && !s.News; i++) Thread.Sleep(200); Mark("news", s.News, s.News ? "" : "It works without, only a few seconds later."); Notes(p);
            Mark("live", null, "Text yourself or ask a friend to text you now."); Hint("Now have a new text sent to your iPhone, a group text too if you can. Then press Copy log and paste it to me in the chat."); Ui(() => { send.Enabled = true; look.Start(); });
        }
        private void Notes(Device p) { Mark("notes", null); try { s.StartNotes(p.Id); Mark("notes", true, "Allow it on the iPhone if it asks."); } catch (Exception e) { s.Say("Notifications: " + Session.Why(e)); Mark("notes", false, "Only needed to see which group a text is from."); } }
        private static string Days(List<Row> rows) { var d = rows.Select(r => When(r.At)).Where(x => x != null).Select(x => x.Value).ToList(); if (d.Count == 0) return ""; var n = (int)(DateTime.Now - d.Min()).TotalDays; return n == 0 ? ", all from the last day" : ", the oldest from " + n + (n == 1 ? " day" : " days") + " ago"; }
        private static DateTime? When(string at) { DateTime d; return at.Length >= 15 && DateTime.TryParseExact(at.Substring(0, 15), "yyyyMMdd'T'HHmmss", CultureInfo.InvariantCulture, DateTimeStyles.None, out d) ? d : (DateTime?)null; }
        private void Show(List<Row> rows) { Ui(() => { Head(rows.Count == 0 ? "No texts yet." : "Your latest texts, only on this screen:"); foreach (var r in rows.OrderByDescending(x => x.At, StringComparer.Ordinal).Take(8)) { var w = When(r.At); latest.Controls.Add(Words((r.Name != "" ? r.Name : r.Address) + (w == null ? "" : "   " + w.Value.ToString("MMM d, h:mm tt", CultureInfo.InvariantCulture)), Gold)); var t = Words(r.Text.Length > 140 ? r.Text.Substring(0, 140) + "…" : r.Text, Light); t.Margin = new Padding(0, 0, 0, 10); latest.Controls.Add(t); } }); }
        // News can be missing on some phones, so the list is also read again every few seconds.
        private void Look() { if (busy) return; busy = true; Task.Run(() => { try { var rows = s.List("inbox", 200, 0); var fresh = rows.Where(r => known.Add(r.Handle)).ToList(); if (fresh.Count > 0) { Live(); Show(rows); } } catch (Exception e) { s.Say("Looking again: " + Session.Why(e)); Ui(look.Stop); Mark("live", came, "The connection ended. Run it again."); } busy = false; }); }
        private void Live() { came = true; Mark("live", true, "It works. Golem can use this."); }
        private void Heard(string kind, Dictionary<string, object> d) { if (kind == "news" && (bool)d["on"]) Mark("news", true); else if (kind == "changed") { object t; if (d.TryGetValue("type", out t) && (string)t == "NewMessage") Ui(Look); } else if (kind == "note" && !(bool)d["old"]) { Mark("notes", true, (string)d["subtitle"] != "" ? "A group text named its group." : "A text's notification came through."); } }
        private void Send() { var n = new string(to.Text.Where(c => char.IsDigit(c) || c == '+').ToArray()); if (!MapClient.IsAddress(n)) { MessageBox.Show(this, "Type your own number with +1 in front.", Text); return; } send.Enabled = false; Task.Run(() => { try { s.Send(n, "Test from my PC"); Hint("The iPhone took the text. Check that it is in Messages on your iPhone."); } catch (Exception e) { Hint("It was not sent: " + Session.Why(e)); } Ui(() => { send.Enabled = true; }); }); }
        private void Copy() { var b = new StringBuilder(); foreach (var x in Steps) b.AppendLine(marks[x[0]].Text.Replace("\n    ", ":")); b.AppendLine(); lock (s.Log) foreach (var l in s.Log) b.AppendLine(l); try { Clipboard.SetText(b.ToString()); copy.Text = "Copied"; } catch (Exception) { MessageBox.Show(this, "Windows did not let me copy. Try again.", Text); } }
    }
}
