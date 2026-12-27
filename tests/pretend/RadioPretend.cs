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
        private readonly int messages, notes; private TcpListener news; private NetworkStream line;
        public RadioPretend(string[] a) { messages = int.Parse(a[0]); notes = int.Parse(a[1]); }
        public string State() { return "on"; }
        public List<Device> Phones() { return new List<Device> { new Device { Id = "pretend", Name = "Test iPhone", Connected = true, IsPhone = true }, new Device { Id = "ears", Name = "Headphones" } }; }
        public void ListenForNews(Action<Stream> came, Action<string> log) { news = new TcpListener(IPAddress.Loopback, 0); news.Start(); new Thread(() => { try { for (;;) { var c = news.AcceptTcpClient(); new Thread(() => came(c.GetStream())) { IsBackground = true }.Start(); } } catch (Exception) { /* closed */ } }) { IsBackground = true }.Start(); }
        public void Invite(Action<string> log) { }
        // The pretend phone hears first where its news goes, which a real one reads from the record that Windows publishes.
        public Line OpenMessages(string id) { var c = new TcpClient(); c.Connect(IPAddress.Loopback, messages); c.NoDelay = true; var s = c.GetStream(); int p = ((IPEndPoint)news.LocalEndpoint).Port; s.Write(new[] { (byte)(p >> 8), (byte)p }, 0, 2); return new Line { Stream = s, Owner = c, AsksFeatures = true, About = "Pretend." }; }
        public void StartNotes(string id, Action<byte[]> source, Action<byte[]> data, Action ready, Action<string> log)
        {
            var c = new TcpClient(); c.Connect(IPAddress.Loopback, notes); c.NoDelay = true; line = c.GetStream(); ready(); // kind, length, bytes
            new Thread(() => { try { for (;;) { int k = line.ReadByte(), n = line.ReadByte(); if (k < 0 || n < 0) return; var b = new byte[n]; for (int at = 0; at < n;) { int r = line.Read(b, at, n - at); if (r <= 0) return; at += r; } if (k == 1) source(b); else data(b); } } catch (Exception) { /* closed */ } }) { IsBackground = true }.Start();
        }
        public void WriteNotes(byte[] ask) { line.WriteByte((byte)ask.Length); line.Write(ask, 0, ask.Length); }
        public void Dispose() { if (news != null) news.Stop(); }
    }
}
