using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Threading.Tasks;

namespace Golem.Phone
{
    // The phone said no. Code is its OBEX answer without the last bit.
    internal sealed class ObexException : Exception
    {
        public readonly int Code;
        public ObexException(int code, string during) : base("The iPhone answered " + Name(code) + " to " + during + ".") { Code = code; }
        public static string Name(int code)
        {
            switch (code) { case 0x40: return "bad request"; case 0x41: return "unauthorized"; case 0x43: return "forbidden"; case 0x44: return "not found"; case 0x4F: return "not acceptable"; case 0x4C: return "precondition failed"; case 0x50: return "internal error"; case 0x51: return "not implemented"; case 0x53: return "unavailable"; default: return "0x" + code.ToString("X2"); }
        }
    }
    // One packet: what it asks or answers, and its headers.
    internal sealed class Packet
    {
        public int Code; public byte[] Extra = new byte[0]; public readonly List<KeyValuePair<byte, byte[]>> Headers = new List<KeyValuePair<byte, byte[]>>();
        public Packet(int code, params byte[] extra) { Code = code; Extra = extra; }
        public Packet Add(byte id, byte[] value) { Headers.Add(new KeyValuePair<byte, byte[]>(id, value)); return this; }
        public Packet Name(string s) { return Add(0x01, s.Length == 0 ? new byte[0] : Encoding.BigEndianUnicode.GetBytes(s + "\0")); }
        public Packet Type(string s) { return Add(0x42, Encoding.ASCII.GetBytes(s + "\0")); }
        public byte[] Get(byte id) { foreach (var h in Headers) if (h.Key == id) return h.Value; return null; }
        public string TypeText { get { var b = Get(0x42); return b == null ? "" : Encoding.ASCII.GetString(b).TrimEnd('\0'); } }
        // The two top bits of a header id say how its size is written.
        private static int Size(KeyValuePair<byte, byte[]> h) { int k = h.Key >> 6; return k == 2 ? 2 : k == 3 ? 5 : 3 + h.Value.Length; }
        public int Length { get { int n = 3 + Extra.Length; foreach (var h in Headers) n += Size(h); return n; } }
        public byte[] Bytes()
        {
            int size = Length; if (size > 0xFFFF) throw new IOException("Too large for one packet."); var m = new MemoryStream(size); m.WriteByte((byte)Code); m.WriteByte((byte)(size >> 8)); m.WriteByte((byte)size); m.Write(Extra, 0, Extra.Length);
            foreach (var h in Headers) { m.WriteByte(h.Key); if (h.Key >> 6 < 2) { int n = h.Value.Length + 3; m.WriteByte((byte)(n >> 8)); m.WriteByte((byte)n); } m.Write(h.Value, 0, h.Value.Length); }
            return m.ToArray();
        }
        // extra: how many bytes stand before the headers. Only the answer to a connect (4), a connect (4) and a set path (2) have some.
        public static Packet Read(Stream s, Func<int, int> extra)
        {
            var head = Exactly(s, 3); int size = head[1] << 8 | head[2]; if (size < 3) throw new IOException("Not a valid packet."); var rest = Exactly(s, size - 3); int at = extra(head[0]); if (at > rest.Length) at = rest.Length;
            var p = new Packet(head[0], Cut(rest, 0, at));
            while (at < rest.Length)
            {
                byte id = rest[at]; int k = id >> 6, from = at + 1, n; if (k == 2) n = 1; else if (k == 3) n = 4; else { if (at + 3 > rest.Length) break; n = (rest[at + 1] << 8 | rest[at + 2]) - 3; from = at + 3; }
                if (n < 0 || from + n > rest.Length) throw new IOException("A header is cut off."); p.Add(id, Cut(rest, from, n)); at = from + n;
            }
            return p;
        }
        private static byte[] Cut(byte[] b, int from, int n) { var r = new byte[n]; Buffer.BlockCopy(b, from, r, 0, n); return r; }
        private static byte[] Exactly(Stream s, int n) { var b = new byte[n]; int got = 0; while (got < n) { int r = s.Read(b, got, n - got); if (r <= 0) throw new EndOfStreamException("The connection ended."); got += r; } return b; }
    }
    // Application parameters: tag, length, value.
    internal sealed class Params
    {
        private readonly MemoryStream m = new MemoryStream();
        public Params Raw(byte tag, params byte[] v) { m.WriteByte(tag); m.WriteByte((byte)v.Length); m.Write(v, 0, v.Length); return this; }
        public Params U8(byte tag, int v) { return Raw(tag, (byte)v); }
        public Params U16(byte tag, int v) { return Raw(tag, (byte)(v >> 8), (byte)v); }
        public Params U32(byte tag, uint v) { return Raw(tag, (byte)(v >> 24), (byte)(v >> 16), (byte)(v >> 8), (byte)v); }
        public byte[] Bytes() { return m.ToArray(); }
        public static byte[] Find(byte[] all, byte tag) { if (all == null) return null; for (int i = 0; i + 2 <= all.Length; i += 2 + all[i + 1]) if (all[i] == tag && i + 2 + all[i + 1] <= all.Length) { var r = new byte[all[i + 1]]; Buffer.BlockCopy(all, i + 2, r, 0, r.Length); return r; } return null; }
    }
    // The asking side. One request at a time; a phone that does not answer in time loses the connection, because a late answer would belong to the wrong question.
    internal sealed class ObexClient : IDisposable
    {
        private const int Mine = 8192, Limit = 8 * 1024 * 1024; private readonly Stream s; private readonly IDisposable owner; private byte[] id; private int max = 255; private readonly object one = new object();
        public int Wait = 20000; public bool Closed { get; private set; }
        public ObexClient(Stream stream, IDisposable owner) { s = stream; this.owner = owner; }
        private Packet Ask(Packet p, int extra)
        {
            if (Closed) throw new IOException("The connection to the iPhone is closed.");
            var t = Task.Run(() => { var b = p.Bytes(); s.Write(b, 0, b.Length); s.Flush(); return Packet.Read(s, _ => extra); });
            try { if (!t.Wait(Wait)) { Dispose(); t.ContinueWith(x => x.Exception); throw new TimeoutException("The iPhone did not answer in time."); } return t.Result; }
            catch (AggregateException e) { Dispose(); throw new IOException("The connection to the iPhone ended. " + e.InnerException.Message); }
        }
        public Packet Connect(byte[] target, byte[] parameters, string during = "opening the messages")
        {
            lock (one)
            {
                var p = new Packet(0x80, 0x10, 0, Mine >> 8, Mine & 255).Add(0x46, target); if (parameters != null) p.Add(0x4C, parameters);
                var r = Ask(p, 4); if (r.Code != 0xA0) throw new ObexException(r.Code & 0x7F, during); if (r.Extra.Length == 4) max = Math.Max(255, r.Extra[2] << 8 | r.Extra[3]); id = r.Get(0xCB); return r;
            }
        }
        private Packet New(int code, params byte[] extra) { var p = new Packet(code, extra); if (id != null) p.Add(0xCB, id); return p; }
        // An empty name goes to the top.
        public void SetPath(string name) { lock (one) { var r = Ask(New(0x85, 2, 0).Name(name), 0); if (r.Code != 0xA0) throw new ObexException(r.Code & 0x7F, "opening a folder"); } }
        public byte[] Get(string type, string name, byte[] parameters, string during, out byte[] answer)
        {
            lock (one)
            {
                var p = New(0x83); if (name != null) p.Name(name); p.Type(type); if (parameters != null) p.Add(0x4C, parameters);
                var body = new MemoryStream(); answer = null;
                for (int turns = 0; ; turns++)
                {
                    var r = Ask(p, 0); answer = answer ?? r.Get(0x4C); foreach (var h in r.Headers) if (h.Key == 0x48 || h.Key == 0x49) body.Write(h.Value, 0, h.Value.Length);
                    if (r.Code == 0xA0) return body.ToArray(); if (r.Code != 0x90) throw new ObexException(r.Code & 0x7F, during);
                    if (body.Length > Limit || turns > 20000) { Dispose(); throw new IOException("The iPhone sent more than fits."); } p = new Packet(0x83);
                }
            }
        }
        // Returns the name the phone gave to what was sent, or "".
        public string Put(string type, string name, byte[] parameters, byte[] body, string during)
        {
            lock (one)
            {
                var p = New(0x02); if (name != null) p.Name(name); p.Type(type); if (parameters != null) p.Add(0x4C, parameters); int at = 0; string given = "";
                for (;;)
                {
                    int room = max - p.Length - 3, n = Math.Max(0, Math.Min(room, body.Length - at)); bool last = at + n >= body.Length; var part = new byte[n]; Buffer.BlockCopy(body, at, part, 0, n);
                    if (last || n > 0) p.Add(last ? (byte)0x49 : (byte)0x48, part); if (last) p.Code = 0x82; at += n; var r = Ask(p, 0); var nm = r.Get(0x01); if (nm != null) given = Encoding.BigEndianUnicode.GetString(nm).TrimEnd('\0');
                    if (last) { if (r.Code != 0xA0) throw new ObexException(r.Code & 0x7F, during); return given; } if (r.Code != 0x90) throw new ObexException(r.Code & 0x7F, during); p = new Packet(0x02);
                }
            }
        }
        public void Dispose() { if (Closed) return; Closed = true; try { owner.Dispose(); } catch (Exception) { /* gone already */ } }
    }
    // The answering side, for the phone's news. It takes only reports with the right type and has nothing to give.
    internal static class ObexListener
    {
        public static void Serve(Stream s, byte[] target, string type, Action<byte[]> got)
        {
            var body = new MemoryStream(); string kind = "";
            for (;;)
            {
                var p = Packet.Read(s, c => c == 0x80 ? 4 : c == 0x85 ? 2 : 0); Packet a;
                switch (p.Code)
                {
                    case 0x80: { var t = p.Get(0x46); bool right = t != null && t.Length == 16 && Same(t, target); a = new Packet(right ? 0xA0 : 0xC3, 0x10, 0, 0x20, 0); if (right) a.Add(0xCB, new byte[] { 0, 0, 0, 1 }).Add(0x4A, target); break; }
                    case 0x02: case 0x82:
                        if (p.TypeText.Length > 0) kind = p.TypeText; foreach (var h in p.Headers) if ((h.Key == 0x48 || h.Key == 0x49) && body.Length < 262144) body.Write(h.Value, 0, h.Value.Length);
                        if (p.Code == 0x02) { a = new Packet(0x90); break; }
                        a = new Packet(kind == type ? 0xA0 : 0xCF); if (kind == type) { var b = body.ToArray(); Answer(s, a); body.SetLength(0); kind = ""; got(b); continue; } body.SetLength(0); kind = ""; break;
                    case 0x81: Answer(s, new Packet(0xA0)); return; case 0xFF: body.SetLength(0); kind = ""; a = new Packet(0xA0); break;
                    default: a = new Packet(0xD1); break;
                }
                Answer(s, a);
            }
        }
        private static void Answer(Stream s, Packet p) { var b = p.Bytes(); s.Write(b, 0, b.Length); s.Flush(); }
        private static bool Same(byte[] a, byte[] b) { for (int i = 0; i < a.Length; i++) if (a[i] != b[i]) return false; return true; }
    }
}
