using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Speech.Recognition;
using System.Threading;

namespace Golem
{
    // Windows' own offline speech recognition. Sound never leaves the PC and is never saved.
    internal sealed class Listen : IDisposable
    {
        private SpeechRecognitionEngine engine; private readonly Action<string, string> report; private readonly object gate = new object();
        public Listen(Action<string, string> report) { this.report = report; }
        private static RecognizerInfo Pick() { return SpeechRecognitionEngine.InstalledRecognizers().OrderBy(r => r.Culture.Name == CultureInfo.CurrentCulture.Name ? 0 : 1).FirstOrDefault(r => r.Culture.TwoLetterISOLanguageName == "en"); }
        public static bool Available() { try { return Pick() != null; } catch (Exception) { return false; } }
        public void Start(string mode)
        {
            lock (gate)
            {
                Stop(); var info = Pick(); if (info == null) throw new Exception("Windows has no English speech recognition installed.");
                var e = new SpeechRecognitionEngine(info); bool wake = mode == "wake";
                try
                {
                    if (wake) { var c = new Choices("hey golem", "okay golem"); var b = new GrammarBuilder(c) { Culture = info.Culture }; e.LoadGrammar(new Grammar(b)); }
                    else { e.LoadGrammar(new DictationGrammar()); e.EndSilenceTimeout = TimeSpan.FromMilliseconds(700); e.SpeechHypothesized += (s, a) => report("partial", a.Result.Text); }
                    e.SpeechRecognized += (s, a) => { if (wake ? a.Result.Confidence > 0.75f : a.Result.Confidence > 0.12f) report(wake ? "wake" : "heard", a.Result.Text); };
                    e.AudioLevelUpdated += (s, a) => { if (!wake) report("level", a.AudioLevel.ToString(CultureInfo.InvariantCulture)); };
                    try { e.SetInputToDefaultAudioDevice(); } catch (Exception x) { throw new Exception("MIC " + Exact(x)); } // Golem says what it means
                    e.RecognizeAsync(RecognizeMode.Multiple); engine = e;
                }
                catch (Exception) { e.Dispose(); throw; }
            }
        }
        // The words of Windows' own error, with its number.
        private static string Exact(Exception x) { while (x.InnerException != null) x = x.InnerException; return x.GetType().Name + ": " + x.Message.Trim() + " (0x" + x.HResult.ToString("X8") + ")"; }
        // The words in a recording that Golem's window made, for when this program cannot open the microphone. It stays in memory.
        public string Hear(byte[] wav)
        {
            Stop(); var info = Pick(); if (info == null) throw new Exception("Windows has no English speech recognition installed.");
            using (var e = new SpeechRecognitionEngine(info)) using (var sound = new MemoryStream(wav)) using (var done = new ManualResetEvent(false))
            {
                var words = new List<string>(); Exception wrong = null; e.LoadGrammar(new DictationGrammar()); e.EndSilenceTimeout = TimeSpan.FromMilliseconds(700);
                e.SpeechRecognized += (s, a) => { if (a.Result.Confidence > 0.12f) lock (words) words.Add(a.Result.Text); }; e.RecognizeCompleted += (s, a) => { wrong = a.Error; done.Set(); };
                e.SetInputToWaveStream(sound); e.RecognizeAsync(RecognizeMode.Multiple); if (!done.WaitOne(50000)) { e.RecognizeAsyncCancel(); throw new Exception("Windows took too long to work out what you said."); }
                if (wrong != null) throw new Exception("Windows could not work out what you said. " + Exact(wrong)); lock (words) return string.Join(" ", words);
            }
        }
        public void Stop() { lock (gate) { if (engine == null) return; var e = engine; engine = null; try { e.RecognizeAsyncCancel(); } catch (Exception) { /* already stopped */ } e.Dispose(); } }
        public void Dispose() { Stop(); }
    }
}
