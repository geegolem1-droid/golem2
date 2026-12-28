# Listens for Athena's name with the speech recognition that is built into Windows. Everything stays on this computer.
# It writes one line for each thing that happens. It ends when Athena closes its input.
# -Low is how sure Windows has to be of "Athena", -Before of "Anansi", the name from before 3.1.0, which still works.
param([string]$Try = '', [double]$Low = 0.2, [double]$Before = 0.2)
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
  public static double SureBefore = 0.2;
  // As people say them: "uh-THEE-nuh", and "uh-NAHN-see" or "uh-NAN-see".
  static readonly string[] Sounds = { "AX TH I N AX", "AE TH I N AX", "EH TH I N AX", "AX TH IH N AX", "AX TH I N AA" };
  static readonly string[] SoundsBefore = { "AX N AA N S I", "AX N AE N S I", "AE N AA N S I", "AE N AE N S I", "AX N AA N Z I", "AX N AE N Z I" };
  const double SureLast = 0.5;
  // Words that sound much like the name get their own place, so they are not taken for it.
  static readonly string[] Alike = { "Nancy", "and Nancy", "fancy", "a fancy", "answer", "an answer", "the answer", "and see", "and so", "and then", "Anna", "Anna said", "Anna sees", "banana", "bananas", "nonsense", "analysis", "announce", "announcing", "a nap", "in an", "on and", "an engine", "an ounce", "and he", "Kansas", "pansy", "Hannah", "nanny", "no and see", "another", "nasty", "a nice", "and nice", "finance", "romance",
    "Tina", "a Tina", "Christina", "Katrina", "Serena", "Selena", "Medina", "Adina", "Athens", "in Athens", "a theme", "the theme", "a thing", "the thing", "anything", "a thin", "a thinner", "and then", "and then a", "then a", "in the", "at the", "a thief", "a theater", "a theory", "ether", "either", "a scene", "a cinema", "arena", "the arena", "hyena", "marina", "ballerina", "Argentina", "patina", "a team", "a teen", "eighteen", "machina", "Ethan", "and Ethan", "anthem", "an athlete", "athletic", "I think", "I think a", "a thank you" };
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
  // first: words come before the name, as in "open my grades, Athena". more: words come after it.
  static Grammar Called(bool first, bool more, CultureInfo culture, string name) {
    var doc = new SrgsDocument(); doc.Culture = culture; doc.PhoneticAlphabet = SrgsPhoneticAlphabet.Ups;
    var rule = new SrgsRule("call"); rule.Scope = SrgsRuleScope.Public;
    if (first) rule.Elements.Add(SrgsRuleRef.Dictation);
    else { var opener = new SrgsOneOf(); foreach (var o in Openers) opener.Add(new SrgsItem(o)); var maybe = new SrgsItem(0, 1); maybe.Add(opener); rule.Elements.Add(maybe); }
    var said = new SrgsOneOf();
    foreach (var sound in Sounds) Spoken(said, "Athena", sound);
    foreach (var sound in SoundsBefore) Spoken(said, "Anansi", sound);
    rule.Elements.Add(said);
    if (more) rule.Elements.Add(SrgsRuleRef.Dictation);
    doc.Rules.Add(rule); doc.Root = rule;
    return new Grammar(doc) { Name = name };
  }
  static void Spoken(SrgsOneOf said, string name, string sound) {
    var word = new SrgsToken(name); word.Pronunciation = sound;
    var item = new SrgsItem(); item.Add(word); said.Add(item);
  }
  // How sure it is that the name was said at the start: in the result itself, or in another reading of the same sound
  // that fits better than every reading with a word like "Nancy" or "an answer".
  static double Name(RecognitionResult r, out string kind, out string name) {
    kind = ""; name = "";
    if (r == null || r.Grammar == null) return 0;
    double best = NameIn(r, out name);
    if (best > 0) { kind = r.Grammar.Name; return best; }
    double like = r.Grammar.Name == "alike" ? r.Confidence : 0, fit = 0;
    foreach (var other in r.Alternates) {
      if (other.Grammar == null) continue;
      if (other.Grammar.Name == "alike") like = Math.Max(like, other.Confidence);
      string which; double sure = NameIn(other, out which);
      if (sure > 0 && other.Confidence > fit) { fit = other.Confidence; best = sure; kind = other.Grammar.Name; name = which; }
    }
    return fit > like ? Math.Min(best, fit) : 0;
  }
  static string Called(RecognizedWordUnit w) {
    var text = w.Text.Trim('.', ',', '?', '!');
    return text.Equals("Athena", StringComparison.OrdinalIgnoreCase) ? "athena" : text.Equals("Anansi", StringComparison.OrdinalIgnoreCase) ? "anansi" : "";
  }
  static double NameIn(RecognizedPhrase p, out string name) {
    name = "";
    if (p.Grammar == null || (p.Grammar.Name != "name" && p.Grammar.Name != "request" && p.Grammar.Name != "last")) return 0;
    // At the end of a sentence many words could be meant, so there it has to be clearer.
    if (p.Grammar.Name == "last") { var end = p.Words[p.Words.Count - 1]; name = Called(end); return p.Words.Count > 1 && name != "" && end.Confidence >= SureLast ? end.Confidence : 0; }
    for (int i = 0; i < p.Words.Count && i < 2; i++) { name = Called(p.Words[i]); if (name != "") return p.Words[i].Confidence; }
    return 0;
  }
  static bool Enough(string name, double sure) { return name != "" && sure >= (name == "anansi" ? SureBefore : Sure); }
  // Windows throws away what it is not sure about, and a quiet or unusual voice often ends up there. So both kinds of result come here.
  static void Heard(RecognitionResult r) {
    try {
      string kind, name; double sure = Name(r, out kind, out name);
      if (!Enough(name, sure)) return;
      int rate; string sound = Sound(r, out rate);
      if (sound.Length == 0) return;
      Say(string.Format(CultureInfo.InvariantCulture, "{{\"heard\":\"{0}\",\"name\":\"{4}\",\"sure\":{1:0.00},\"rate\":{2},\"audio\":\"{3}\"}}", kind, sure, rate, sound, name));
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

  // For the self-test: computer voices say the lines, and this reports which of them would wake Athena.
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
            double best = 0; string grammar = "", called = ""; int bytes = 0;
            for (int n = 0; n < 5; n++) {
              RecognitionResult r = null;
              rejected = null;
              try { r = ear.Recognize(TimeSpan.FromSeconds(3)); } catch (InvalidOperationException) { }
              r = r ?? rejected;
              if (r == null) break;
              string kind, name; double sure = Name(r, out kind, out name);
              if (sure > best) { best = sure; grammar = kind; called = name; int rate; bytes = Sound(r, out rate).Length; }
            }
            Say(string.Format(CultureInfo.InvariantCulture, "{{\"line\":\"{0}\",\"voice\":\"{1}\",\"wakes\":{2},\"sure\":{3:0.00},\"kind\":\"{4}\",\"audio\":{5}}}", line, v.VoiceInfo.Name, Enough(called, best) ? "true" : "false", best, grammar, bytes));
          }
        }
      }
      Say("{\"done\":true}");
    }
  }
}
'@
  [AnansiEar]::Sure = [Math]::Max(0.04, [Math]::Min(0.5, $Low))
  [AnansiEar]::SureBefore = [Math]::Max(0.04, [Math]::Min(0.5, $Before))
  if ($Try) { [AnansiEar]::Trial($Try) } else { [AnansiEar]::Listen() }
} catch { [Console]::Error.WriteLine($_.Exception.Message); [Console]::Out.WriteLine('{"error":"unavailable"}'); [Console]::Out.Flush() }
