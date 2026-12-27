using System;
using System.Collections.Generic;
using System.IO;
using System.Text;

namespace Golem.Phone
{
    // Apple's published Notification Center Service. Used for one thing: a text's notification names the group it was written in, which Bluetooth's messages leave out.
    // First only the app of a notification is asked for. For every app but Messages it ends there, so what other apps say never reaches this PC.
    internal sealed class Notes
    {
        public static readonly Guid Service = new Guid("7905F431-B5CE-4E99-A40F-4B1E122D00D0"), Source = new Guid("9FBF120D-6301-42D9-8C58-25E699A21DBD"), Control = new Guid("69D1D8F3-45E1-49A8-9821-9BBDFDAAD9D9"), Data = new Guid("22EAC6E9-24D6-4BB5-BE44-B36ACE7C7BFB");
        public const string Messages = "com.apple.MobileSMS"; private static readonly byte[] First = { 0 }, Rest = { 1, 2, 3, 5 };
        private sealed class Job { public byte[] Uid; public byte[] Want; public bool Old; public DateTime Since; }
        private readonly Queue<Job> todo = new Queue<Job>(); private Job now; private readonly List<byte> got = new List<byte>(); private readonly Action<byte[]> write; private readonly Action<Dictionary<string, object>> found; private readonly object one = new object();
        public int Asked, Answered;
        public Notes(Action<byte[]> write, Action<Dictionary<string, object>> found) { this.write = write; this.found = found; }
        // Eight bytes: what happened, flags, category, count, number.
        public void OnSource(byte[] v)
        {
            if (v.Length != 8 || v[0] > 1) return; if (v[2] != 4 && v[2] != 0) return; // only new or changed, and only from the categories that Messages uses: Social and Other
            lock (one) { if (todo.Count < 200) todo.Enqueue(new Job { Uid = new[] { v[4], v[5], v[6], v[7] }, Want = First, Old = (v[1] & 4) != 0 }); } Next();
        }
        // The phone takes one question at a time. One that is never answered, because the notification is gone, is given up after ten seconds.
        public void Next()
        {
            byte[] ask;
            lock (one)
            {
                if (now != null && (DateTime.UtcNow - now.Since).TotalSeconds < 10) return; now = null; got.Clear(); if (todo.Count == 0) return; now = todo.Dequeue(); now.Since = DateTime.UtcNow;
                var m = new MemoryStream(); m.WriteByte(0); m.Write(now.Uid, 0, 4); foreach (var a in now.Want) { m.WriteByte(a); if (a >= 1 && a <= 3) { int max = a == 3 ? 1024 : 128; m.WriteByte((byte)max); m.WriteByte((byte)(max >> 8)); } } ask = m.ToArray(); Asked++;
            }
            write(ask);
        }
        public void Failed() { lock (one) { now = null; got.Clear(); } }
        // An answer can come in pieces and has no total length: it is whole when every part that was asked for is there.
        public void OnData(byte[] v)
        {
            Dictionary<string, object> ready = null;
            lock (one)
            {
                if (now == null) return; got.AddRange(v); if (got.Count > 65536) { now = null; got.Clear(); return; } if (got.Count < 5) return; for (int i = 0; i < 4; i++) if (got[1 + i] != now.Uid[i] || got[0] != 0) { got.Clear(); return; }
                var parts = new Dictionary<int, string>(); int at = 5; while (at + 3 <= got.Count) { int id = got[at], n = got[at + 1] | got[at + 2] << 8; if (at + 3 + n > got.Count) return; parts[id] = Encoding.UTF8.GetString(got.ToArray(), at + 3, n); at += 3 + n; }
                foreach (var a in now.Want) if (!parts.ContainsKey(a)) return; Answered++; var job = now; now = null; got.Clear();
                if (job.Want == First) { if (parts[0] == Messages) { var q = todo.ToArray(); todo.Clear(); todo.Enqueue(new Job { Uid = job.Uid, Want = Rest, Old = job.Old }); foreach (var x in q) todo.Enqueue(x); } }
                else ready = new Dictionary<string, object> { { "title", parts[1] }, { "subtitle", parts[2] }, { "text", parts[3] }, { "at", parts[5] }, { "old", job.Old } };
            }
            if (ready != null) found(ready); Next();
        }
    }
}
