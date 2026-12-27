using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;

namespace Golem.Phone
{
    // Takes the owner from nothing to a working line, one thing to do at a time. It finds the iPhone among the paired devices, sees whether both halves of Bluetooth are paired, pairs afresh when they are not, and notices by itself when the switches on the iPhone are on.
    // What it says is a word for the step; the window that shows it has the sentences. Next() is the owner's press, and a number that both screens show waits for their yes.
    internal sealed class Guide
    {
        private readonly Session s; private readonly Action<string, string> tell; private readonly AutoResetEvent pressed = new AutoResetEvent(false); private volatile bool stop, yes, fresh; public bool Running { get; private set; } public int Patience = 8000, Settle = 15000;
        public Guide(Session s, Action<string, string> tell) { this.s = s; this.tell = tell; }
        public void Next(bool answer) { yes = answer; pressed.Set(); }
        // From the start again, also when both halves seem to be there.
        public void Afresh() { fresh = true; pressed.Set(); }
        public void Stop() { stop = true; pressed.Set(); }
        private void Step(string step, string more = "") { s.Say("Step: " + step); tell(step, more); }
        private bool Rest(int ms) { pressed.WaitOne(ms); return !stop; }
        private bool Press() { pressed.Reset(); pressed.WaitOne(); return !stop; }
        private static readonly string[] Never = { "AudioVideo", "Peripheral", "Imaging", "Wearable", "Toy" };
        private Device Find(bool deep)
        {
            var all = s.Phones(); var d = all.Where(p => p.IsPhone).OrderByDescending(p => p.Name.IndexOf("iphone", StringComparison.OrdinalIgnoreCase) >= 0).ThenByDescending(p => p.Classic && p.Low).ThenByDescending(p => p.Classic).FirstOrDefault(); if (d != null || !deep) return d;
            // Renamed, and Windows does not know what kind it is: only a phone offers calls and contacts.
            foreach (var p in all.Where(p => p.Classic && !Never.Any(n => p.Kind.StartsWith(n)))) { string o = ""; try { o = s.Offers(p.Id); } catch (Exception e) { o = Session.Why(e); } s.Say("A paired device of an unknown kind offers: " + o); if (o.Contains("112F") || o.Contains("1132")) return p; } return null;
        }
        private static string Halves(Device d) { return d == null ? "no iPhone" : (d.Classic && d.Low ? "both halves" : d.Classic ? "only the ordinary half" : "only the Low Energy half") + ", kind " + d.Kind + (d.Connected ? ", connected" : ", not connected"); }
        // The id of the phone once its messages are open, or null when the owner stopped.
        public string Run()
        {
            if (Running) return null; Running = true; stop = false; fresh = false; try { return Go(); } finally { Running = false; }
        }
        private string Go()
        {
            for (string was = ""; ;) { var st = s.State; if (st == "on") break; if (st != was) Step(st == "none" ? "nobt" : "btoff"); was = st; if (st == "none") return null; if (!Rest(2000)) return null; }
            if (Session.PhoneLinkOpen) { Step("phonelink"); if (!Press()) return null; s.Say("Phone Link closed: " + Session.ClosePhoneLink()); }
            Step("look"); s.Ready(); var d = Find(true); s.Say("Found: " + Halves(d)); bool tried = false;
            for (; ; )
            {
                if (d != null && !fresh) { if (Open(d, !tried)) return d.Id; tried = true; if (stop) return null; }
                if (d == null || fresh || !d.Low || !d.Classic)
                {
                    if (d != null) { Step("forget", Environment.MachineName); try { s.Unpair(d.Id); } catch (Exception e) { s.Say("Removing the old pairing: " + Session.Why(e)); } if (!Press()) return null; }
                    fresh = false; d = Pair(); if (d == null) return null; tried = true;
                }
                if (Switches(d)) return d.Id; if (stop) return null; // or start afresh
            }
        }
        private Device Pair()
        {
            // Whatever gets paired now is the phone, also when it has another name.
            var before = new HashSet<string>(s.Phones().Select(p => p.Id)); Func<Device> fresher = () => s.Phones().Where(p => !before.Contains(p.Id)).OrderByDescending(p => p.IsPhone).ThenByDescending(p => p.Classic && p.Low).FirstOrDefault() ?? Find(false);
            Step("tap", Environment.MachineName); Device d; for (int i = 0; (d = fresher()) == null; i++) { if (i == 25) Step("tap-more", Environment.MachineName); if (!Rest(2000)) return null; }
            s.Say("It is paired now: " + Halves(d)); Step("half"); for (var until = DateTime.UtcNow.AddMilliseconds(Settle); !(d.Low && d.Classic) && DateTime.UtcNow < until;) { if (!Rest(1500)) return null; d = fresher() ?? d; } // the second half often follows by itself
            if (!(d.Low && d.Classic)) { try { s.Complete(d.Id, pin => { Step("pin", pin); return Press() && yes; }); } catch (Exception e) { s.Say("The other half: " + Session.Why(e)); } if (stop) return null; d = fresher() ?? d; s.Say("After asking for the other half: " + Halves(d)); } return d;
        }
        private bool Open(Device d, bool offers)
        {
            if (!d.Classic) return false; if (Session.PhoneLinkOpen) s.Say("Phone Link closed again: " + Session.ClosePhoneLink());
            if (offers) try { s.Say("The iPhone offers: " + s.Offers(d.Id)); } catch (Exception e) { s.Say("What the iPhone offers: " + Session.Why(e)); }
            try { s.Connect(d.Id); return true; } catch (Exception e) { s.Say("Connecting: " + Session.Why(e)); return false; }
        }
        // The switches can take minutes to appear, and only while this PC asks for notifications. So it keeps asking and trying.
        private bool Switches(Device d)
        {
            Step("switches", Environment.MachineName); bool notes = false; for (int i = 0; !stop && !fresh; i++)
            {
                if (!notes && i % 3 == 0) try { s.StartNotes(d.Id); notes = true; } catch (Exception e) { s.Say("Notifications: " + Session.Why(e)); }
                if (Open(d, i % 8 == 0)) return true; if (i == 20) Step("switches-more", Environment.MachineName); if (!Rest(Patience)) return false; if (i % 4 == 3) d = Find(false) ?? s.Phones().FirstOrDefault(p => p.Name == d.Name && p.Classic) ?? d;
            }
            return false;
        }
    }
}
