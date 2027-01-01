using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

namespace Golem.Phone
{
    // The owner's iPhone over Bluetooth. Started by Golem, talks only over its own input and output, one JSON line per message, and knows a fixed list of commands. It has no internet, writes no file and keeps nothing.
    internal static class Program
    {
        private static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = 16 * 1024 * 1024 }; private static readonly object Out = new object(); private static StreamWriter output; private static Session session; private static Guide guide;
        private static void Write(object o) { string s; lock (Json) s = Json.Serialize(o); lock (Out) { output.WriteLine(s); output.Flush(); } }
        private static string Str(Dictionary<string, object> a, string k, int max) { object v; if (!a.TryGetValue(k, out v) || v == null) return ""; var s = v as string; if (s == null || s.Length > max) throw new Exception(k + " is not valid."); return s; }
        private static int Int(Dictionary<string, object> a, string k, int def, int min, int max) { object v; if (!a.TryGetValue(k, out v) || v == null) return def; int n = Convert.ToInt32(v); if (n < min || n > max) throw new Exception(k + " is out of range."); return n; }
        private static Dictionary<string, object> D(params object[] kv) { var d = new Dictionary<string, object>(); for (int i = 0; i < kv.Length; i += 2) d[(string)kv[i]] = kv[i + 1]; return d; }
        private static int Main(string[] args)
        {
            output = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)); var input = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
#if PRETEND
            IRadio radio = new RadioPretend(args);
#else
            IRadio radio = new RadioWindows();
#endif
            session = new Session(radio, (kind, d) => { d["event"] = kind; Write(d); }); var tick = new Timer(_ => session.Tick(), null, 3000, 3000);
            var work = new System.Collections.Concurrent.BlockingCollection<Dictionary<string, object>>(); var hands = new Thread(() => { foreach (var m in work.GetConsumingEnumerable()) Handle(m); }) { IsBackground = true }; hands.SetApartmentState(ApartmentState.MTA); hands.Start();
            for (string line; (line = input.ReadLine()) != null;) { Dictionary<string, object> m; try { lock (Json) m = Json.Deserialize<Dictionary<string, object>>(line); } catch (Exception) { continue; } if (m != null) work.Add(m); }
            tick.Dispose(); var end = new Thread(() => { try { session.Dispose(); } catch (Exception) { /* closing anyway */ } }) { IsBackground = true }; end.Start(); end.Join(2000); return 0; // Golem closed, so this goes too
        }
        private static void Handle(Dictionary<string, object> m)
        {
            object id; m.TryGetValue("id", out id);
            try { object a; m.TryGetValue("args", out a); Write(D("id", id, "ok", true, "value", Run(Str(m, "cmd", 40), a as Dictionary<string, object> ?? new Dictionary<string, object>()))); }
            catch (Exception e) { Exception x = e; while (x is AggregateException && x.InnerException != null) x = x.InnerException; var o = x as ObexException; Write(D("id", id, "ok", false, "error", x.Message, "code", o == null ? 0 : o.Code, "open", session.Open)); }
        }
        private static object Run(string cmd, Dictionary<string, object> a)
        {
            switch (cmd)
            {
                case "hello": return D("version", "1.0.0", "bluetooth", session.State);
                case "phones": return session.Phones().Where(p => p.IsPhone || p.Classic).Select(p => (object)D("id", p.Id, "name", p.Name, "connected", p.Connected, "phone", p.IsPhone, "both", p.Low && p.Classic)).ToList();
                case "ready": session.Ready(); return true;
                case "connect": return session.Connect(Str(a, "phone", 400));
                case "disconnect": session.Close(); return true;
                case "list": return session.List(Str(a, "folder", 40), Int(a, "max", 100, 1, 1000), Int(a, "skip", 0, 0, 60000)).Select(r => (object)D("handle", r.Handle, "at", r.At, "name", r.Name, "address", r.Address, "to", r.To, "text", r.Text, "type", r.Type, "read", r.Read, "sent", r.Sent)).ToList();
                case "read": { var f = session.Read(Str(a, "handle", 32)); return D("text", f.Text, "type", f.Type, "read", f.Read, "from", Who(f.From), "to", f.To.Select(Who).ToList()); }
                case "seen": { object v; a.TryGetValue("read", out v); session.Seen(Str(a, "handle", 32), !(v is bool) || (bool)v); return true; }
                case "send": return D("handle", session.Send(Str(a, "to", 120), Str(a, "text", 4000)));
                case "contacts": return session.Contacts(Str(a, "phone", 400)).Select(c => (object)D("name", c.Name, "values", c.Values)).ToList();
                case "notes": session.StartNotes(Str(a, "phone", 400)); return true;
                case "log": lock (session.Log) return session.Log.ToList();
                case "phonelink": return Session.PhoneLinkOpen;
                case "phonelink_close": return Session.ClosePhoneLink();
                // The guided way. It runs beside the other commands and tells its steps as events: guide { step, more }, and at the end the phone's id with the step "ready".
                case "guide": if (guide == null) guide = new Guide(session, (step, more) => Write(D("event", "guide", "step", step, "more", more)))
#if PRETEND
                    { Patience = 300, Settle = 300 }
#endif
                    ; if (!guide.Running) new Thread(() => { string id = null; try { id = guide.Run(); } catch (Exception e) { session.Say("The guide stopped: " + Session.Why(e)); } string name = ""; if (id != null) try { name = session.Phones().Where(p => p.Id == id).Select(p => p.Name).FirstOrDefault() ?? ""; } catch (Exception) { /* the name can wait */ } Write(D("event", "guide", "step", id == null ? "end" : "ready", "more", id ?? "", "name", name)); }) { IsBackground = true }.Start(); return true;
                case "guide_next": { object v; a.TryGetValue("yes", out v); if (guide != null) guide.Next(!(v is bool) || (bool)v); return true; }
                case "guide_afresh": if (guide != null) guide.Afresh(); return true;
                case "guide_stop": if (guide != null) guide.Stop(); return true;
                default: throw new Exception("Unknown command.");
            }
        }
        private static object Who(Person p) { return D("name", p.Name, "tel", p.Tel, "email", p.Email); }
    }
}
