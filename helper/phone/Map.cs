using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;

namespace Golem.Phone
{
    internal sealed class Person { public string Name = "", Tel = "", Email = ""; }
    internal sealed class ContactEntry { public string Name = ""; public readonly List<string> Values = new List<string>(); }
    internal sealed class Row { public string Handle, At, Name, Address, To, Text, Type; public bool Read, Sent; }
    internal sealed class Full { public string Text = "", Type = ""; public bool Read; public Person From = new Person(); public readonly List<Person> To = new List<Person>(); }

    // Bluetooth's Message Access Profile, the way a car shows texts. Written after the public specification (MAP 1.4).
    internal sealed class MapClient : IDisposable
    {
        public static readonly byte[] Target = Id("bb582b40420c11dbb0de0800200c9a66"), News = Id("bb582b41420c11dbb0de0800200c9a66"), Book = Id("796135f0f0c511d809660800200c9a66");
        public const string Report = "x-bt/MAP-event-report"; private readonly ObexClient o;
        private static byte[] Id(string hex) { var b = new byte[16]; for (int i = 0; i < 16; i++) b[i] = Convert.ToByte(hex.Substring(i * 2, 2), 16); return b; }
        public MapClient(Stream s, IDisposable owner) { o = new ObexClient(s, owner); }
        public bool Closed { get { return o.Closed; } }
        public int Wait { set { o.Wait = value; } }
        // asks: the phone's own record says that it wants to know what this side can do. Then go to the folder where the message folders are.
        public void Open(bool asks) { o.Connect(Target, asks ? new Params().U32(0x29, 0x7F).Bytes() : null); Home(); }
        private void Home() { o.SetPath(""); o.SetPath("telecom"); o.SetPath("msg"); }
        // Tells the phone to report new messages. It then opens a connection of its own to this PC.
        public void Notify(bool on) { o.Put("x-bt/MAP-NotificationRegistration", null, new Params().U8(0x0E, on ? 1 : 0).Bytes(), new byte[] { 0x30 }, "asking for news of new messages"); }
        public List<string> Folders()
        {
            byte[] a; string x = Encoding.UTF8.GetString(o.Get("x-obex/folder-listing", null, new Params().U16(0x01, 100).Bytes(), "listing the folders", out a)); var r = new List<string>();
            foreach (Match m in Regex.Matches(x, "<folder\\b[^>]*?\\bname\\s*=\\s*\"([^\"]*)\"")) r.Add(WebUtility.HtmlDecode(m.Groups[1].Value)); return r;
        }
        public List<Row> List(string folder, int max, int skip)
        {
            byte[] a; var b = o.Get("x-bt/MAP-msg-listing", folder, new Params().U16(0x01, max).U16(0x02, skip).U8(0x13, 255).U32(0x10, 0x1FFFFF).Bytes(), "listing messages", out a); return Rows(Encoding.UTF8.GetString(b));
        }
        private static readonly Regex Msg = new Regex("<msg\\s+((?:[\\w:-]+\\s*=\\s*\"[^\"]*\"\\s*)+)/?>", RegexOptions.CultureInvariant), Attr = new Regex("([\\w:-]+)\\s*=\\s*\"([^\"]*)\"", RegexOptions.CultureInvariant);
        public static List<Row> Rows(string xml)
        {
            var r = new List<Row>();
            foreach (Match m in Msg.Matches(xml))
            {
                var d = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase); foreach (Match x in Attr.Matches(m.Groups[1].Value)) d[x.Groups[1].Value] = WebUtility.HtmlDecode(x.Groups[2].Value);
                Func<string, string> g = k => { string v; return d.TryGetValue(k, out v) ? v : ""; }; string h = g("handle"); if (!Regex.IsMatch(h, "^[0-9A-Fa-f]{1,32}$")) continue;
                r.Add(new Row { Handle = h, At = g("datetime"), Name = g("sender_name"), Address = g("sender_addressing"), To = g("recipient_addressing"), Text = g("subject"), Type = g("type"), Read = g("read") == "yes", Sent = g("sent") == "yes" });
            }
            return r;
        }
        public Full Read(string handle) { byte[] a; return Parse(o.Get("x-bt/message", handle, new Params().U8(0x0A, 0).U8(0x14, 1).Bytes(), "opening a message", out a)); }
        public void Seen(string handle, bool read) { o.Put("x-bt/messageStatus", handle, new Params().U8(0x17, 0).U8(0x18, read ? 1 : 0).Bytes(), new byte[] { 0x30 }, "marking a message"); }
        // Asks the phone to look for new messages. Not every phone has this.
        public void Refresh() { o.Put("x-bt/MAP-messageUpdate", null, null, new byte[] { 0x30 }, "looking for new messages"); }
        public string Send(string to, string text) { return o.Put("x-bt/message", "outbox", new Params().U8(0x0B, 0).U8(0x0C, 1).U8(0x14, 1).Bytes(), Build(to, text), "sending"); }

        // The address becomes part of the message's own structure, so only a plain number or an email address gets through: nothing in it can add a second person.
        public static bool IsAddress(string s) { return s != null && (Regex.IsMatch(s, "^\\+?[0-9]{3,20}\\z") || s.Length <= 120 && Regex.IsMatch(s, "^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\\.[A-Za-z0-9-]+)+\\z")); }
        public static byte[] Build(string to, string text)
        {
            if (!IsAddress(to)) throw new ArgumentException("That is not a phone number or an email address."); if (string.IsNullOrWhiteSpace(text)) throw new ArgumentException("There is no text to send.");
            string body = Regex.Replace(text.Replace("\r\n", "\n").Replace('\r', '\n').Replace("\0", ""), "(?m)^(/*(?:BEGIN|END):)", "/$1").Replace("\n", "\r\n"), msg = "BEGIN:MSG\r\n" + body + "\r\nEND:MSG\r\n";
            return Encoding.UTF8.GetBytes("BEGIN:BMSG\r\nVERSION:1.0\r\nSTATUS:READ\r\nTYPE:SMS_GSM\r\nFOLDER:telecom/msg/outbox\r\nBEGIN:VCARD\r\nVERSION:2.1\r\nN:\r\nTEL:\r\nEND:VCARD\r\nBEGIN:BENV\r\nBEGIN:VCARD\r\nVERSION:2.1\r\nN:\r\n"
                + (to.IndexOf('@') > 0 ? "EMAIL:" : "TEL:") + to + "\r\nEND:VCARD\r\nBEGIN:BBODY\r\nCHARSET:UTF-8\r\nLENGTH:" + Encoding.UTF8.GetByteCount(msg) + "\r\n" + msg + "END:BBODY\r\nEND:BENV\r\nEND:BMSG\r\n");
        }
        public static Full Parse(byte[] raw)
        {
            string s = Encoding.UTF8.GetString(raw); var f = new Full(); int text = s.IndexOf("BEGIN:MSG", StringComparison.Ordinal), end = s.LastIndexOf("END:MSG", StringComparison.Ordinal), env = s.IndexOf("BEGIN:BENV", StringComparison.Ordinal); string head = text < 0 ? s : s.Substring(0, text);
            var t = Regex.Match(head, "(?m)^TYPE:([^\\r\\n]*)"); f.Type = t.Success ? t.Groups[1].Value.Trim() : ""; f.Read = Regex.IsMatch(head, "(?m)^STATUS:READ\\s*$");
            // Cards before the envelope are who wrote it, cards inside it are who got it.
            foreach (Match c in Regex.Matches(head, "BEGIN:VCARD(.*?)END:VCARD", RegexOptions.Singleline)) { var p = Card(c.Groups[1].Value); if (env < 0 || c.Index < env) { if (f.From.Tel + f.From.Email + f.From.Name == "") f.From = p; } else f.To.Add(p); }
            if (text >= 0 && end > text) { string b = s.Substring(text + 9, end - text - 9); b = Regex.Replace(b, "^\\r?\\n", ""); b = Regex.Replace(b, "\\r?\\n\\z", ""); f.Text = Regex.Replace(b.Replace("\r\n", "\n"), "(?m)^/(/*(?:BEGIN|END):)", "$1"); }
            return f;
        }
        private static Person Card(string s)
        {
            var p = new Person(); string n = ""; s = Regex.Replace(s, "\\r?\\n[ \\t]", ""); // long lines go on in the next one
            foreach (Match m in Regex.Matches(s, "(?m)^(?:[\\w-]+\\.)?([A-Za-z-]+)((?:;[^:\\r\\n]*)?):([^\\r\\n]*)"))
            {
                string k = m.Groups[1].Value.ToUpperInvariant(), v = m.Groups[3].Value.Trim(); if (m.Groups[2].Value.ToUpperInvariant().Contains("QUOTED-PRINTABLE")) v = Printable(v);
                if (k == "TEL" && p.Tel == "") p.Tel = v; else if (k == "EMAIL" && p.Email == "") p.Email = v; else if (k == "FN") p.Name = Plain(v); else if (k == "N") { var x = Regex.Split(v, "(?<!\\\\);"); n = Plain(((x.Length > 1 ? x[1] : "") + " " + x[0]).Trim()); }
            }
            if (p.Name == "") p.Name = n; return p;
        }
        internal static string Plain(string v) { return Regex.Replace(v, "\\\\(.)", m => m.Groups[1].Value == "n" ? " " : m.Groups[1].Value).Trim(); }
        internal static string Printable(string v) { var m = new MemoryStream(); for (int i = 0; i < v.Length; i++) { byte b; if (v[i] == '=' && i + 2 < v.Length + 0 && byte.TryParse(v.Substring(i + 1, 2), System.Globalization.NumberStyles.HexNumber, null, out b)) { m.WriteByte(b); i += 2; } else { var x = Encoding.UTF8.GetBytes(v[i].ToString()); m.Write(x, 0, x.Length); } } return Encoding.UTF8.GetString(m.ToArray()); }
        // One report of the phone: what happened to which message.
        public static List<Dictionary<string, object>> Events(byte[] xml)
        {
            var r = new List<Dictionary<string, object>>();
            foreach (Match m in Regex.Matches(Encoding.UTF8.GetString(xml), "<event\\s+((?:[\\w:-]+\\s*=\\s*\"[^\"]*\"\\s*)+)/?>")) { var d = new Dictionary<string, object>(); foreach (Match x in Attr.Matches(m.Groups[1].Value)) { string k = x.Groups[1].Value; if (k == "type" || k == "handle" || k == "folder") d[k] = WebUtility.HtmlDecode(x.Groups[2].Value); } r.Add(d); }
            return r;
        }
        public void Dispose() { o.Dispose(); }
    }

    // Bluetooth's Phone Book Access Profile (PBAP 1.2): only names, phone numbers and email addresses, without photos or notes.
    internal static class PhoneBook
    {
        public static List<ContactEntry> Pull(Stream s, IDisposable owner, bool asks)
        {
            using (var o = new ObexClient(s, owner) { Wait = 35000 })
            {
                o.Connect(MapClient.Book, asks ? new Params().U32(0x10, 0x03).Bytes() : null, "opening the contacts");
                byte[] a; var raw = o.Get("x-bt/phonebook", "telecom/pb.vcf", new Params().Raw(0x06, 0, 0, 0, 0, 0, 0, 0x01, 0x87).U8(0x07, 1).U16(0x04, 65535).U16(0x05, 0).Bytes(), "reading the contacts", out a);
                return Parse(Encoding.UTF8.GetString(raw));
            }
        }
        public static List<ContactEntry> Parse(string vcf)
        {
            var list = new List<ContactEntry>();
            foreach (Match c in Regex.Matches(vcf ?? "", "BEGIN:VCARD(.*?)END:VCARD", RegexOptions.Singleline | RegexOptions.IgnoreCase))
            {
                var entry = new ContactEntry(); string n = "", s = Regex.Replace(c.Groups[1].Value, "\\r?\\n[ \\t]", "");
                foreach (Match m in Regex.Matches(s, "(?m)^(?:[\\w-]+\\.)?([A-Za-z-]+)((?:;[^:\\r\\n]*)?):([^\\r\\n]*)"))
                {
                    string k = m.Groups[1].Value.ToUpperInvariant(), p = m.Groups[2].Value.ToUpperInvariant(), v = m.Groups[3].Value.Trim();
                    if (p.Contains("QUOTED-PRINTABLE")) v = MapClient.Printable(v);
                    if (k == "FN" && entry.Name == "") entry.Name = MapClient.Plain(v);
                    else if (k == "N" && n == "") { var x = Regex.Split(v, "(?<!\\\\);"); n = MapClient.Plain(((x.Length > 1 ? x[1] : "") + " " + x[0]).Trim()); }
                    else if ((k == "TEL" || k == "EMAIL") && v.Length > 0 && !entry.Values.Contains(v)) entry.Values.Add(v);
                }
                if (entry.Name == "") entry.Name = n;
                if (entry.Name.Length > 0 && entry.Values.Count > 0) list.Add(entry);
            }
            return list;
        }
    }
}
