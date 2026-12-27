# Listens for Anansi's name with the speech recognition that is built into Windows. Everything stays on this computer.
# It writes one line for each thing that happens. It ends when Anansi closes its input.
param([string]$Try = '', [double]$Low = 0.2)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
try {
  Add-Type -AssemblyName System.Speech
  Add-Type -ReferencedAssemblies System.Speech, System.Xml -TypeDefinition @'
using System;
using System.Globalization;
using System.IO;
using System.Speech.AudioFormat;
using System.Speech.Recognition;
using System.Speech.Recognition.SrgsGrammar;
using System.Speech.Synthesis;
using System.Threading;

public static class AnansiEar {
  // Low on purpose: some voices never score higher. An unsure wake is checked again by the words that Gemini hears.
  // Practising the name in Settings sets it to what this person's voice reaches.
  public static double Sure = 0.2;
  const double SureLast = 0.5;
  // Words that sound much like the name get their own place, so they are not taken for it.
  static readonly string[] Alike = { "Nancy", "and Nancy", "fancy", "a fancy", "answer", "an answer", "the answer", "and see", "and so", "and then", "Anna", "Anna said", "Anna sees", "banana", "bananas", "nonsense", "analysis", "announce", "announcing", "a nap", "in an", "on and", "an engine", "an ounce", "and he", "Kansas", "pansy", "Hannah", "nanny", "no and see", "another", "nasty", "a nice", "and nice", "finance", "romance" };
  static readonly string[] Openers = { "hey", "hi", "hello", "okay", "so", "now", "um", "yo", "and", "well", "alright", "please" };
  static readonly object Gate = new object();
  static void Say(string line) { lock (Gate) { Console.Out.WriteLine(line); Console.Out.Flush(); } }

  static SpeechRecognitionEngine Make() {
    RecognizerInfo pick = null;
    foreach (var r in SpeechRecognitionEngine.InstalledRecognizers()) if (r.Culture.TwoLetterISOLanguageName == "en" && (pick == null || r.Culture.Name == CultureInfo.CurrentUICulture.Name)) pick = r;
    if (pick == null) return null;
    var ear = new SpeechRecognitionEngine(pick);
    // The name alone, or with a request after it, both with or without "hey". All other speech goes to the free grammar, so it is not forced to sound like the name.
    ear.LoadGrammar(Called(false, false, pick.Culture, "name"));
    ear.LoadGrammar(Called(false, true, pick.Culture, "request"));
    ear.LoadGrammar(Called(true, false, pick.Culture, "last"));
    ear.LoadGrammar(new DictationGrammar() { Name = "other" });
    var alike = new GrammarBuilder(); alike.Culture = pick.Culture; alike.Append(new Choices(Openers), 0, 1); alike.Append(new Choices(Alike)); alike.AppendDictation();
    ear.LoadGrammar(new Grammar(alike) { Name = "alike" });
    var late = new GrammarBuilder(); late.Culture = pick.Culture; late.AppendDictation(); late.Append(new Choices(Alike));
    ear.LoadGrammar(new Grammar(late) { Name = "alike" });
    ear.MaxAlternates = 10;
    ear.EndSilenceTimeout = TimeSpan.FromMilliseconds(500);
    ear.EndSilenceTimeoutAmbiguous = TimeSpan.FromMilliseconds(700);
    return ear;
  }
  // The name as people say it: "uh-NAHN-see" and "uh-NAN-see".
  // first: words come before the name, as in "open my grades, Anansi". more: words come after it.
  static Grammar Called(bool first, bool more, CultureInfo culture, string name) {
    var doc = new SrgsDocument(); doc.Culture = culture; doc.PhoneticAlphabet = SrgsPhoneticAlphabet.Ups;
    var rule = new SrgsRule("call"); rule.Scope = SrgsRuleScope.Public;
    if (first) rule.Elements.Add(SrgsRuleRef.Dictation);
    else { var opener = new SrgsOneOf(); foreach (var o in Openers) opener.Add(new SrgsItem(o)); var maybe = new SrgsItem(0, 1); maybe.Add(opener); rule.Elements.Add(maybe); }
    var said = new SrgsOneOf();
    foreach (var sound in new[] { "AX N AA N S I", "AX N AE N S I", "AE N AA N S I", "AE N AE N S I", "AX N AA N Z I", "AX N AE N Z I" }) {
      var word = new SrgsToken("Anansi"); word.Pronunciation = sound;
      var item = new SrgsItem(); item.Add(word); said.Add(item);
    }
    rule.Elements.Add(said);
    if (more) rule.Elements.Add(SrgsRuleRef.Dictation);
    doc.Rules.Add(rule); doc.Root = rule;
    return new Grammar(doc) { Name = name };
  }
  // How sure it is that the name was said at the start: in the result itself, or in another reading of the same sound
  // that fits better than every reading with a word like "Nancy" or "an answer".
  static double Name(RecognitionResult r, out string kind) {
    kind = "";
    if (r == null || r.Grammar == null) return 0;
    double best = NameIn(r);
    if (best > 0) { kind = r.Grammar.Name; return best; }
    double like = r.Grammar.Name == "alike" ? r.Confidence : 0, fit = 0;
    foreach (var other in r.Alternates) {
      if (other.Grammar == null) continue;
      if (other.Grammar.Name == "alike") like = Math.Max(like, other.Confidence);
      double sure = NameIn(other);
      if (sure > 0 && other.Confidence > fit) { fit = other.Confidence; best = sure; kind = other.Grammar.Name; }
    }
    return fit > like ? Math.Min(best, fit) : 0;
  }
  static double NameIn(RecognizedPhrase p) {
    if (p.Grammar == null || (p.Grammar.Name != "name" && p.Grammar.Name != "request" && p.Grammar.Name != "last")) return 0;
    // At the end of a sentence many words could be meant, so there it has to be clearer.
    if (p.Grammar.Name == "last") { var end = p.Words[p.Words.Count - 1]; return p.Words.Count > 1 && end.Text.Trim('.', ',', '?', '!').Equals("Anansi", StringComparison.OrdinalIgnoreCase) && end.Confidence >= SureLast ? end.Confidence : 0; }
    for (int i = 0; i < p.Words.Count && i < 2; i++) {
      if (p.Words[i].Text.Trim('.', ',', '?', '!').Equals("Anansi", StringComparison.OrdinalIgnoreCase)) return p.Words[i].Confidence;
    }
    return 0;
  }
  // Windows throws away what it is not sure about, and a quiet or unusual voice often ends up there. So both kinds of result come here.
  static void Heard(RecognitionResult r) {
    try {
      string kind; double sure = Name(r, out kind);
      if (sure < Sure) return;
      int rate; string sound = Sound(r, out rate);
      if (sound.Length == 0) return;
      Say(string.Format(CultureInfo.InvariantCulture, "{{\"heard\":\"{0}\",\"sure\":{1:0.00},\"rate\":{2},\"audio\":\"{3}\"}}", kind, sure, rate, sound));
    } catch (Exception) { }
  }
  static string Sound(RecognitionResult r, out int rate) {
    rate = 16000;
    if (r.Audio == null || r.Audio.Format.BitsPerSample != 16 || r.Audio.Format.ChannelCount != 1) return "";
    rate = r.Audio.Format.SamplesPerSecond;
    using (var m = new MemoryStream()) { r.Audio.WriteToAudioStream(m); return Convert.ToBase64String(m.ToArray()); }
  }

  public static void Listen() {
    using (var ear = Make()) {
      if (ear == null) { Say("{\"error\":\"language\"}"); return; }
      try { ear.SetInputToDefaultAudioDevice(); } catch (Exception) { Say("{\"error\":\"microphone\"}"); return; }
      ear.SpeechRecognized += delegate(object s, SpeechRecognizedEventArgs e) { Heard(e.Result); };
      ear.SpeechRecognitionRejected += delegate(object s, SpeechRecognitionRejectedEventArgs e) { Heard(e.Result); };
      ear.RecognizeCompleted += delegate(object s, RecognizeCompletedEventArgs e) { if (e.Error != null || e.InputStreamEnded) Say("{\"error\":\"microphone\"}"); };
      ear.RecognizeAsync(RecognizeMode.Multiple);
      Say("{\"ready\":true}");
      while (Console.In.ReadLine() != null) { }
      ear.RecognizeAsyncCancel();
    }
  }

  // For the self-test: computer voices say the lines, and this reports which of them would wake Anansi.
  public static void Trial(string lines) {
    using (var voice = new SpeechSynthesizer())
    using (var ear = Make()) {
      if (ear == null) { Say("{\"error\":\"language\"}"); return; }
      RecognitionResult rejected = null;
      ear.SpeechRecognitionRejected += delegate(object o, SpeechRecognitionRejectedEventArgs e) { rejected = e.Result; };
      foreach (var v in voice.GetInstalledVoices()) {
        if (!v.Enabled || v.VoiceInfo.Culture.TwoLetterISOLanguageName != "en") continue;
        voice.SelectVoice(v.VoiceInfo.Name);
        foreach (var line in lines.Split('|')) {
          using (var m = new MemoryStream()) {
            voice.SetOutputToAudioStream(m, new SpeechAudioFormatInfo(16000, AudioBitsPerSample.Sixteen, AudioChannel.Mono));
            var p = new PromptBuilder(v.VoiceInfo.Culture); p.AppendBreak(TimeSpan.FromMilliseconds(400)); p.AppendText(line); p.AppendBreak(TimeSpan.FromMilliseconds(1200));
            voice.Speak(p); voice.SetOutputToNull();
            m.Position = 0;
            ear.SetInputToAudioStream(m, new SpeechAudioFormatInfo(16000, AudioBitsPerSample.Sixteen, AudioChannel.Mono));
            double best = 0; string grammar = ""; int bytes = 0;
            for (int n = 0; n < 5; n++) {
              RecognitionResult r = null;
              rejected = null;
              try { r = ear.Recognize(TimeSpan.FromSeconds(3)); } catch (InvalidOperationException) { }
              r = r ?? rejected;
              if (r == null) break;
              string kind; double sure = Name(r, out kind);
              if (sure > best) { best = sure; grammar = kind; int rate; bytes = Sound(r, out rate).Length; }
            }
            Say(string.Format(CultureInfo.InvariantCulture, "{{\"line\":\"{0}\",\"voice\":\"{1}\",\"wakes\":{2},\"sure\":{3:0.00},\"kind\":\"{4}\",\"audio\":{5}}}", line, v.VoiceInfo.Name, best >= Sure ? "true" : "false", best, grammar, bytes));
          }
        }
      }
      Say("{\"done\":true}");
    }
  }
}
'@
  [AnansiEar]::Sure = [Math]::Max(0.04, [Math]::Min(0.5, $Low))
  if ($Try) { [AnansiEar]::Trial($Try) } else { [AnansiEar]::Listen() }
} catch { [Console]::Error.WriteLine($_.Exception.Message); [Console]::Out.WriteLine('{"error":"unavailable"}'); [Console]::Out.Flush() }
