using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Threading;

namespace Golem.Phone
{
    // For tests only and never in what ships: the pretend iPhone of tests/fake-iphone.cjs, over the network of this machine. The first number is the port for messages, the second the one for notifications.
    internal sealed class RadioPretend : IRadio
    {
        private readonly int messages, notes, contacts; private TcpListener news; private NetworkStream line;
        public RadioPretend(string[] a) { messages = int.Parse(a[0]); notes = int.Parse(a[1]); for (int i = 2; i < a.Length; i++) { int p; if (a[i] == "half") low = false; else if (int.TryParse(a[i], out p)) contacts = p; } }
        public string State() { return "on"; }
        // "half": the iPhone is paired with its ordinary half only, as Windows' own window can leave it. Forgetting it and pairing again brings the other half first, and the ordinary one when it is asked for.
        private bool classic = true, low = true; private DateTime back = DateTime.MaxValue;
        public List<Device> Phones() { if (DateTime.UtcNow > back) { low = true; back = DateTime.MaxValue; } var r = new List<Device> { new Device { Id = "ears", Name = "Headphones", Kind = "AudioVideo/Headphones" } }; if (classic || low) r.Add(new Device { Id = classic ? "pretend" : "pretend-low", Name = "Test iPhone", Connected = true, IsPhone = true, Classic = classic, Low = low, Kind = "Phone/SmartPhone" }); return r; }
        public void ListenForNews(Action<Stream> came, Action<string> log) { news = new TcpListener(IPAddress.Loopback, 0); news.Start(); new Thread(() => { try { for (;;) { var c = news.AcceptTcpClient(); new Thread(() => came(c.GetStream())) { IsBackground = true }.Start(); } } catch (Exception) { /* closed */ } }) { IsBackground = true }.Start(); }
        public void Invite(Action<string> log) { }
        public string Offers(string id) { return classic ? "111F 112F 1132 and 1 of its own" : "nothing"; }
        public int Unpair(string id, Action<string> log) { classic = low = false; back = DateTime.UtcNow.AddSeconds(1); return 1; }
        public void Complete(string id, Func<string, bool> same, Action<string> log) { if (same("123456")) classic = true; }
        // The pretend phone hears first where its news goes, which a real one reads from the record that Windows publishes.
        public Line OpenMessages(string id) { if (!low || !classic) throw new IOException("The phone does not offer its messages to this PC."); var c = new TcpClient(); c.Connect(IPAddress.Loopback, messages); c.NoDelay = true; var s = c.GetStream(); int p = ((IPEndPoint)news.LocalEndpoint).Port; s.Write(new[] { (byte)(p >> 8), (byte)p }, 0, 2); return new Line { Stream = s, Owner = c, AsksFeatures = true, About = "Pretend." }; }
        public Line OpenContacts(string id) { if (!low || !classic || contacts == 0) throw new IOException("The phone does not share its contacts with this PC."); var c = new TcpClient(); c.Connect(IPAddress.Loopback, contacts); c.NoDelay = true; return new Line { Stream = c.GetStream(), Owner = c, AsksFeatures = true }; }
        public void StartNotes(string id, Action<byte[]> source, Action<byte[]> data, Action ready, Action<string> log)
        {
            var c = new TcpClient(); c.Connect(IPAddress.Loopback, notes); c.NoDelay = true; line = c.GetStream(); ready(); // kind, length, bytes
            new Thread(() => { try { for (;;) { int k = line.ReadByte(), n = line.ReadByte(); if (k < 0 || n < 0) return; var b = new byte[n]; for (int at = 0; at < n;) { int r = line.Read(b, at, n - at); if (r <= 0) return; at += r; } if (k == 1) source(b); else data(b); } } catch (Exception) { /* closed */ } }) { IsBackground = true }.Start();
        }
        public void WriteNotes(byte[] ask) { line.WriteByte((byte)ask.Length); line.Write(ask, 0, ask.Length); }
        public void Dispose() { if (news != null) news.Stop(); }
    }
}
