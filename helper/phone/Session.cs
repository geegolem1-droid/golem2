using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;

namespace Golem.Phone
{
    // Low: Windows holds the phone's second half too, Low Energy. An iPhone shows its switches for messages only to a PC that has both. Kind is a word for the log.
    internal sealed class Device { public string Id, Name, Kind = ""; public bool Connected, IsPhone, Classic = true, Low; }
    internal sealed class Line { public Stream Stream; public IDisposable Owner; public bool AsksFeatures; public string About = ""; }
    // What the program needs from Bluetooth. RadioWindows is the real one, RadioPretend the one for tests.
    internal interface IRadio : IDisposable
    {
        string State(); // on, off or none
        List<Device> Phones();
        void ListenForNews(Action<Stream> came, Action<string> log); // has to stand before the phone is asked for news
        void Invite(Action<string> log); // lets the phone reach this PC over Low Energy, and shows it that this PC would like its notifications
        string Offers(string id); // what the phone offers this PC, as short numbers for the log
        int Unpair(string id, Action<string> log); // both halves of this one phone, asked for by the owner
        void Complete(string id, Func<string, bool> same, Action<string> log); // pairs the half that is missing
        Line OpenMessages(string id);
        Line OpenContacts(string id);
        void StartNotes(string id, Action<byte[]> source, Action<byte[]> data, Action ready, Action<string> log);
        void WriteNotes(byte[] ask);
    }
    // Keeps the connection to one phone. Its log has numbers and answers, never a name, a number or a text.
    internal sealed class Session : IDisposable
    {
        private readonly IRadio radio; private MapClient map; private Notes notes; private bool listening; private readonly Action<string, Dictionary<string, object>> tell; public readonly List<string> Log = new List<string>();
        public bool News { get; private set; } public bool NotesOn { get; private set; }
        public Session(IRadio radio, Action<string, Dictionary<string, object>> tell) { this.radio = radio; this.tell = tell; }
        public void Say(string s) { lock (Log) { Log.Add(DateTime.Now.ToString("HH:mm:ss.f") + "  " + s); if (Log.Count > 600) Log.RemoveAt(0); } }
        public string State { get { return radio.State(); } }
        public List<Device> Phones() { return radio.Phones(); }
        public string Offers(string id) { return radio.Offers(id); }
        public void Complete(string id, Func<string, bool> same) { radio.Complete(id, same, Say); }
        internal const string PhoneLink = "PhoneExperienceHost";
        public static bool PhoneLinkOpen { get { return System.Diagnostics.Process.GetProcessesByName(PhoneLink).Length > 0; } }
        // Only one PC program at a time gets a phone's messages. Pressed by the owner; Phone Link opens again like any app.
        public static int ClosePhoneLink() { int n = 0; foreach (var p in System.Diagnostics.Process.GetProcessesByName(PhoneLink)) try { p.Kill(); p.WaitForExit(4000); n++; } catch (Exception) { /* closed by itself */ } return n; }
        public int Unpair(string id) { Close(); return radio.Unpair(id, Say); }
        public bool Open { get { return map != null && !map.Closed; } }
        private MapClient Map { get { if (!Open) throw new IOException("The iPhone is not connected."); return map; } }
        // Also before the phone is paired: it then sees what this PC is for, and offers the switches for it.
        public void Ready() { if (listening) return; listening = true; try { radio.ListenForNews(Heard, Say); Say("Ready for news from the phone."); } catch (Exception e) { Say("The phone's news cannot come in: " + Why(e)); } try { radio.Invite(Say); } catch (Exception e) { Say("Windows does not let me ask for notifications by radio: " + Why(e)); } }
        public Dictionary<string, object> Connect(string id)
        {
            Close(); Ready();
            var line = radio.OpenMessages(id); Say("Bluetooth line to the messages is open. " + line.About); var m = new MapClient(line.Stream, line.Owner);
            try { m.Open(line.AsksFeatures); } catch (Exception e) { Say("The phone did not open its messages: " + e.Message); m.Dispose(); throw; }
            map = m; Say("The phone opened its messages."); List<string> folders = new List<string>(); try { folders = m.Folders(); Say("Folders: " + string.Join(", ", folders.Select(Known))); } catch (ObexException e) { Say(e.Message); }
            bool asked = false; try { m.Notify(true); asked = true; Say("Asked the phone to report new messages."); } catch (ObexException e) { Say(e.Message); }
            return new Dictionary<string, object> { { "folders", folders }, { "asked", asked } };
        }
        private static string Known(string f) { return new[] { "inbox", "sent", "outbox", "deleted", "draft" }.Contains(f.ToLowerInvariant()) ? f.ToLowerInvariant() : "another one"; }
        private void Heard(Stream s)
        {
            News = true; Say("The phone opened its line for news."); tell("news", new Dictionary<string, object> { { "on", true } });
            try { ObexListener.Serve(s, MapClient.News, MapClient.Report, b => { foreach (var e in MapClient.Events(b)) { object t; e.TryGetValue("type", out t); Say("News: " + ((t as string) ?? "?").Substring(0, Math.Min(40, ((t as string) ?? "?").Length))); tell("changed", e); } }); }
            catch (Exception e) { Say("The line for news ended: " + Why(e)); }
            News = false; tell("news", new Dictionary<string, object> { { "on", false } });
        }
        public List<Row> List(string folder, int max, int skip) { var r = Map.List(folder, max, skip); Say("List of " + Known(folder) + ": " + r.Count + (r.Count > 0 ? ", " + r.Count(x => x.Read) + " read, kinds " + string.Join(" ", r.Select(x => x.Type).Distinct().Take(5)) : "")); return r; }
        public Full Read(string handle) { return Map.Read(handle); }
        public void Seen(string handle, bool read) { Map.Seen(handle, read); }
        public string Send(string to, string text) { try { string h = Map.Send(to, text); Say("The phone took a message to send."); return h; } catch (Exception e) { Say("Not sent: " + Why(e)); throw; } }
        public List<ContactEntry> Contacts(string id)
        {
            var line = radio.OpenContacts(id); Say("Bluetooth line to the contacts is open.");
            var list = PhoneBook.Pull(line.Stream, line.Owner, line.AsksFeatures); Say("Contacts read: " + list.Count + "."); return list;
        }
        public void StartNotes(string id)
        {
            NotesOn = false; Notes n = null; n = new Notes(b => { try { radio.WriteNotes(b); } catch (Exception e) { Say("The phone did not take a question about a notification: " + Why(e)); n.Failed(); } }, d => { Say("A text's notification came" + ((string)d["subtitle"] != "" ? ", with a group." : ".")); tell("note", d); }); notes = n;
            radio.StartNotes(id, n.OnSource, b => { if (!NotesOn) { NotesOn = true; Say("The phone answers questions about notifications."); tell("notes", new Dictionary<string, object> { { "on", true } }); } n.OnData(b); }, () => Say("Notifications are connected."), Say);
        }
        public void Tick() { var n = notes; if (n != null) try { n.Next(); } catch (Exception e) { Say(Why(e)); } }
        public static string Why(Exception e) { while (e is AggregateException && e.InnerException != null) e = e.InnerException; return e.Message.Trim() + (e.HResult != 0 && !(e is ObexException) ? " (0x" + e.HResult.ToString("X8") + ")" : ""); }
        public void Close() { if (map != null) { map.Dispose(); map = null; Say("Disconnected."); } }
        public void Dispose() { Close(); radio.Dispose(); }
    }
}
