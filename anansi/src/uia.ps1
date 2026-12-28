# Athena button finder. Reads one JSON request per line and writes one JSON reply per line.
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding $false
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, WindowsBase
try {
  Add-Type -Namespace Anansi -Name Dpi -MemberDefinition '[DllImport("user32.dll")] public static extern System.IntPtr SetThreadDpiAwarenessContext(System.IntPtr c); [DllImport("user32.dll")] public static extern System.IntPtr GetForegroundWindow();'
  [void][Anansi.Dpi]::SetThreadDpiAwarenessContext([IntPtr](-4))
} catch { }

# The reading itself is compiled, because plain PowerShell needs up to a second for a busy web page.
$fast = $false
try {
  Add-Type -ReferencedAssemblies UIAutomationClient, UIAutomationTypes, WindowsBase -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text;
using System.Threading;
using System.Windows.Automation;
using System.Windows.Automation.Text;

public static class AnansiReader {
  static readonly ControlType[] Wanted = { ControlType.Button, ControlType.CheckBox, ControlType.ComboBox, ControlType.Edit, ControlType.Hyperlink, ControlType.ListItem, ControlType.MenuItem,
    ControlType.RadioButton, ControlType.TabItem, ControlType.TreeItem, ControlType.SplitButton, ControlType.Document, ControlType.DataItem, ControlType.Slider };
  static readonly Dictionary<long, bool> Awake = new Dictionary<long, bool>();
  static readonly Condition Visible = new PropertyCondition(AutomationElement.IsOffscreenProperty, false);
  static readonly Condition Controls_ = MakeCondition();
  static readonly Condition Labels = new AndCondition(new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Text), Visible);

  static Condition MakeCondition() {
    var any = new Condition[Wanted.Length];
    for (int i = 0; i < Wanted.Length; i++) any[i] = new PropertyCondition(AutomationElement.ControlTypeProperty, Wanted[i]);
    return new AndCondition(new OrCondition(any), Visible);
  }
  static AutomationElementCollection Find(AutomationElement root, Condition what) {
    var cache = new CacheRequest();
    cache.Add(AutomationElement.NameProperty); cache.Add(AutomationElement.ControlTypeProperty); cache.Add(AutomationElement.BoundingRectangleProperty);
    cache.Add(AutomationElement.IsEnabledProperty); cache.Add(AutomationElement.AutomationIdProperty);
    using (cache.Activate()) return root.FindAll(TreeScope.Descendants, what);
  }
  // One window as it was read: its controls and its visible labels, in reading order.
  class Page { public List<AutomationElement> Controls = new List<AutomationElement>(); public StringBuilder Text = new StringBuilder(); public bool HasDocument; public int Size; }
  static readonly HashSetOfTypes Kinds = new HashSetOfTypes(Wanted);
  class HashSetOfTypes { readonly Dictionary<int, bool> ids = new Dictionary<int, bool>(); public HashSetOfTypes(ControlType[] all) { foreach (var t in all) ids[t.Id] = true; } public bool Has(ControlType t) { return t != null && ids.ContainsKey(t.Id); } }
  static readonly Dictionary<long, bool> TooBig = new Dictionary<long, bool>();

  static void Add(Page p, AutomationElement e) {
    p.Size++;
    var i = e.Cached;
    if (Kinds.Has(i.ControlType)) p.Controls.Add(e);
    if (i.ControlType == ControlType.Document) p.HasDocument = true;
    if (i.ControlType == ControlType.Text && p.Text.Length < 8000 && !string.IsNullOrWhiteSpace(i.Name)) p.Text.Append(i.Name).Append('\n');
  }
  static void Walk(Page p, AutomationElement e, int depth) {
    if (depth > 200) return;
    foreach (AutomationElement c in e.CachedChildren) {
      if (!c.Cached.IsOffscreen) Add(p, c);
      Walk(p, c, depth + 1);
    }
  }
  // Fetching the whole window in one request is several times faster than searching it, except for very long pages.
  static Page ReadOnce(AutomationElement root, long hwnd) {
    var p = new Page();
    if (!TooBig.ContainsKey(hwnd)) {
      try {
        var cache = new CacheRequest();
        cache.Add(AutomationElement.NameProperty); cache.Add(AutomationElement.ControlTypeProperty); cache.Add(AutomationElement.BoundingRectangleProperty);
        cache.Add(AutomationElement.IsEnabledProperty); cache.Add(AutomationElement.AutomationIdProperty); cache.Add(AutomationElement.IsOffscreenProperty);
        cache.AutomationElementMode = AutomationElementMode.None;
        cache.TreeScope = TreeScope.Subtree;
        Walk(p, root.GetUpdatedCache(cache), 0);
        if (p.Size > 3000) TooBig[hwnd] = true;
        return p;
      } catch (Exception) { p = new Page(); }
    }
    foreach (AutomationElement e in Find(root, Controls_)) Add(p, e);
    return p;
  }
  // Chrome, Edge and Electron only build their page's control list after the first request, so wait for it once per window.
  static Page Read(AutomationElement root, long hwnd) {
    var page = ReadOnce(root, hwnd);
    bool known = Awake.ContainsKey(hwnd);
    Awake[hwnd] = true;
    if (known || page.HasDocument || !(root.Current.ClassName ?? "").StartsWith("Chrome_WidgetWin_")) return page;
    for (int n = 0; n < 12; n++) {
      Thread.Sleep(100);
      int before = page.Size;
      page = ReadOnce(root, hwnd);
      if (page.HasDocument && page.Size == before) break;
    }
    return page;
  }
  static string Kind(ControlType t) { return t == null ? "" : t.ProgrammaticName.Replace("ControlType.", ""); }
  static void Str(StringBuilder b, string s) {
    if (s == null) { b.Append("null"); return; }
    b.Append('"');
    foreach (char c in s) {
      if (c == '"' || c == '\\') b.Append('\\').Append(c);
      else if (c < ' ' || c > '~') b.Append("\\u").Append(((int)c).ToString("x4"));
      else b.Append(c);
    }
    b.Append('"');
  }
  static void List(StringBuilder b, List<AutomationElement> all) {
    b.Append('[');
    int n = 0;
    foreach (AutomationElement e in all) {
      var i = e.Cached; var r = i.BoundingRectangle;
      if (r.IsEmpty || r.Width < 2 || r.Height < 2 || double.IsInfinity(r.Width)) continue;
      if (n > 0) b.Append(',');
      b.Append("{\"name\":"); Str(b, i.Name); b.Append(",\"id\":"); Str(b, i.AutomationId); b.Append(",\"type\":"); Str(b, Kind(i.ControlType));
      b.Append(",\"enabled\":").Append(i.IsEnabled ? "true" : "false");
      b.AppendFormat(CultureInfo.InvariantCulture, ",\"x\":{0},\"y\":{1},\"w\":{2},\"h\":{3}}}", (int)r.X, (int)r.Y, (int)r.Width, (int)r.Height);
      if (++n >= 800) break;
    }
    b.Append(']');
  }
  public static string Controls(long hwnd) {
    var b = new StringBuilder();
    List(b, Read(AutomationElement.FromHandle(new IntPtr(hwnd)), hwnd).Controls);
    return b.ToString();
  }
  // The words on the window that are no button or field, with their places. Such as the name in front of a button.
  public static string Words(long hwnd) {
    var all = new List<AutomationElement>(); foreach (AutomationElement e in Find(AutomationElement.FromHandle(new IntPtr(hwnd)), Labels)) if (!string.IsNullOrWhiteSpace(e.Cached.Name)) all.Add(e);
    var b = new StringBuilder(); List(b, all); return b.ToString();
  }
  // What a person would read in the window: its name, the focused field, the controls and the visible text.
  public static string Snapshot(long hwnd, int max) {
    var root = AutomationElement.FromHandle(new IntPtr(hwnd));
    var page = Read(root, hwnd);
    var text = page.Text;
    // Editors such as Notepad keep their text in the document itself instead of in labels.
    if (page.HasDocument && text.Length < 40) {
      try {
        var doc = root.FindFirst(TreeScope.Descendants, new AndCondition(new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Document), Visible));
        object p;
        if (doc != null && doc.TryGetCurrentPattern(TextPattern.Pattern, out p)) {
          foreach (TextPatternRange range in ((TextPattern)p).GetVisibleRanges()) {
            if (text.Length >= max) break;
            text.Append(range.GetText(max - text.Length)).Append('\n');
          }
        }
      } catch (Exception) { }
    }
    if (text.Length == 0) {
      foreach (AutomationElement l in Find(root, Labels)) { text.Append(l.Cached.Name).Append('\n'); if (text.Length >= max) break; }
    }
    if (text.Length > max) text.Length = max;
    var b = new StringBuilder("{\"title\":");
    Str(b, root.Current.Name); b.Append(",\"controls\":"); List(b, page.Controls);
    b.Append(",\"text\":"); Str(b, text.ToString()); b.Append(",\"focused\":");
    try { b.Append(Focused()); } catch (Exception) { b.Append("null"); }
    return b.Append('}').ToString();
  }
  public static string Focused() {
    var b = new StringBuilder(); var e = AutomationElement.FocusedElement;
    Describe(b, e);
    // How many characters are selected, which is what typing would wipe out.
    int selected = 0;
    try {
      object p;
      if (!e.Current.IsPassword && e.TryGetCurrentPattern(TextPattern.Pattern, out p)) foreach (TextPatternRange r in ((TextPattern)p).GetSelection()) selected += r.GetText(4000).Length;
    } catch (Exception) { }
    return b.Append(",\"selected\":").Append(selected).Append('}').ToString();
  }
  // The page or document in a window: the biggest one that can be seen.
  static AutomationElement PageOf(AutomationElement root) {
    AutomationElement best = null; double most = 0;
    foreach (AutomationElement d in root.FindAll(TreeScope.Descendants, new AndCondition(new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Document), Visible))) {
      var r = d.Current.BoundingRectangle;
      if (r.IsEmpty || double.IsInfinity(r.Width) || r.Width < 200 || r.Height < 120) continue;
      if (r.Width * r.Height > most * 1.05) { most = r.Width * r.Height; best = d; }
    }
    return best;
  }
  static AutomationElementCollection Named(AutomationElement root, ControlType type) {
    var cache = new CacheRequest();
    cache.Add(AutomationElement.NameProperty); cache.Add(AutomationElement.IsEnabledProperty);
    using (cache.Activate()) return root.FindAll(TreeScope.Descendants, new PropertyCondition(AutomationElement.ControlTypeProperty, type));
  }
  // A whole chat, also the part that is scrolled out of sight: its address, its text, what is being typed in it, and the names of its buttons in order.
  public static string Chat(long hwnd, int max) {
    var root = AutomationElement.FromHandle(new IntPtr(hwnd));
    if (!Awake.ContainsKey(hwnd)) Read(root, hwnd);
    var doc = PageOf(root); var from = doc ?? root;
    object p; string url = null, text = "";
    if (doc != null) {
      try { if (doc.TryGetCurrentPattern(ValuePattern.Pattern, out p)) url = ((ValuePattern)p).Current.Value; } catch (Exception) { }
      try { if (doc.TryGetCurrentPattern(TextPattern.Pattern, out p)) text = Plain(((TextPattern)p).DocumentRange.GetText(-1)); } catch (Exception) { }
    }
    if (url != null && url.IndexOf("://", StringComparison.Ordinal) < 0) url = null;
    if (string.IsNullOrWhiteSpace(text)) {
      var lines = new StringBuilder();
      foreach (AutomationElement l in Named(from, ControlType.Text)) if (!string.IsNullOrWhiteSpace(l.Cached.Name)) lines.Append(Plain(l.Cached.Name)).Append('\n');
      text = lines.ToString();
    }
    if (text.Length > max) text = text.Substring(text.Length - max);
    var b = new StringBuilder("{\"title\":"); Str(b, root.Current.Name); b.Append(",\"url\":"); Str(b, url); b.Append(",\"text\":"); Str(b, text);
    b.Append(",\"fields\":["); int n = 0;
    foreach (AutomationElement e in Named(from, ControlType.Edit)) {
      if (n >= 12) break;
      try {
        if (e.Current.IsPassword) continue;
        string v = null;
        if (e.TryGetCurrentPattern(TextPattern.Pattern, out p)) v = ((TextPattern)p).DocumentRange.GetText(8000);
        else if (e.TryGetCurrentPattern(ValuePattern.Pattern, out p)) v = ((ValuePattern)p).Current.Value;
        if (string.IsNullOrWhiteSpace(v)) continue;
        if (n++ > 0) b.Append(',');
        Str(b, Plain(v));
      } catch (Exception) { }
    }
    b.Append("],\"buttons\":[");
    var names = new List<AutomationElement>();
    foreach (AutomationElement e in Named(from, ControlType.Button)) if (!string.IsNullOrWhiteSpace(e.Cached.Name)) names.Add(e);
    n = 0;
    for (int i = Math.Max(0, names.Count - 200); i < names.Count; i++) {
      if (n++ > 0) b.Append(',');
      b.Append("{\"name\":"); Str(b, names[i].Cached.Name); b.Append(",\"enabled\":").Append(names[i].Cached.IsEnabled ? "true" : "false").Append('}');
    }
    return b.Append("]}").ToString();
  }
  // Presses the last button with this name on the page, such as the Copy button under the newest reply. No mouse is needed for that.
  public static string PressLast(long hwnd, string name) {
    var root = AutomationElement.FromHandle(new IntPtr(hwnd));
    AutomationElement found = null; object p;
    foreach (AutomationElement e in Named(PageOf(root) ?? root, ControlType.Button)) if (e.Cached.Name != null && e.Cached.Name.Trim() == name) found = e;
    if (found == null || !found.TryGetCurrentPattern(InvokePattern.Pattern, out p)) return "{\"done\":false}";
    var q = (InvokePattern)p;
    var thread = new Thread(delegate () { try { q.Invoke(); } catch (Exception) { } }); thread.IsBackground = true; thread.Start(); thread.Join(700);
    return "{\"done\":true}";
  }
  static string Plain(string s) { return (s ?? "").Replace("\r\n", "\n").Replace('\r', '\n'); }
  static string No(string why) { return "{\"ok\":false,\"why\":\"" + why + "\"}"; }
  // Puts the cursor in the selected field, next to words that are already there, or selects some of them. Checks that it really is there.
  public static string Caret(string find, int start, int length, bool end) {
    var e = AutomationElement.FocusedElement;
    object p;
    if (e == null || e.Current.IsPassword) return No("password");
    if (e.TryGetCurrentPattern(ValuePattern.Pattern, out p) && ((ValuePattern)p).Current.IsReadOnly) return No("readonly");
    if (!e.TryGetCurrentPattern(TextPattern.Pattern, out p)) return No("unsupported");
    var field = (TextPattern)p; var all = field.DocumentRange;
    TextPatternRange at;
    if (end) { at = all.Clone(); at.MoveEndpointByRange(TextPatternRangeEndpoint.Start, all, TextPatternRangeEndpoint.End); }
    else {
      find = Plain(find);
      string text = Plain(all.GetText(-1));
      int first = text.IndexOf(find, StringComparison.Ordinal);
      if (first < 0) return No("none");
      if (text.IndexOf(find, first + 1, StringComparison.Ordinal) >= 0) return No("many");
      TextPatternRange r = null;
      try { r = all.FindText(find, false, false); } catch (Exception) { }
      if (r == null || Plain(r.GetText(-1)) != find) {
        r = all.Clone(); r.MoveEndpointByRange(TextPatternRangeEndpoint.End, all, TextPatternRangeEndpoint.Start);
        if (first > 0) r.MoveEndpointByUnit(TextPatternRangeEndpoint.Start, TextUnit.Character, first);
        r.MoveEndpointByUnit(TextPatternRangeEndpoint.End, TextUnit.Character, find.Length);
        if (Plain(r.GetText(-1)) != find) return No("unplaced");
      }
      at = r.Clone();
      if (start >= find.Length) at.MoveEndpointByRange(TextPatternRangeEndpoint.Start, r, TextPatternRangeEndpoint.End);
      else {
        at.MoveEndpointByRange(TextPatternRangeEndpoint.End, r, TextPatternRangeEndpoint.Start);
        if (start > 0) at.MoveEndpointByUnit(TextPatternRangeEndpoint.Start, TextUnit.Character, start);
        var lead = r.Clone(); lead.MoveEndpointByRange(TextPatternRangeEndpoint.End, at, TextPatternRangeEndpoint.Start);
        if (start > 0 && Plain(lead.GetText(-1)) != find.Substring(0, start)) return No("unplaced");
        if (length > 0) {
          at.MoveEndpointByUnit(TextPatternRangeEndpoint.End, TextUnit.Character, length);
          if (Plain(at.GetText(-1)) != find.Substring(start, length)) return No("unplaced");
        }
      }
    }
    var prev = at.Clone(); prev.MoveEndpointByRange(TextPatternRangeEndpoint.End, at, TextPatternRangeEndpoint.Start); prev.MoveEndpointByUnit(TextPatternRangeEndpoint.Start, TextUnit.Character, -1);
    var next = at.Clone(); next.MoveEndpointByRange(TextPatternRangeEndpoint.Start, at, TextPatternRangeEndpoint.End); next.MoveEndpointByUnit(TextPatternRangeEndpoint.End, TextUnit.Character, 1);
    at.Select();
    for (int n = 0; n < 15; n++) {
      Thread.Sleep(20);
      var now = field.GetSelection();
      if (now.Length != 1 || now[0].CompareEndpoints(TextPatternRangeEndpoint.Start, at, TextPatternRangeEndpoint.Start) != 0 || now[0].CompareEndpoints(TextPatternRangeEndpoint.End, at, TextPatternRangeEndpoint.End) != 0) continue;
      var b = new StringBuilder("{\"ok\":true,\"prev\":"); Str(b, Plain(prev.GetText(2))); b.Append(",\"next\":"); Str(b, Plain(next.GetText(2)));
      return b.Append('}').ToString();
    }
    return No("unplaced");
  }
  static void Describe(StringBuilder b, AutomationElement e) {
    var i = e.Current;
    string value = null;
    if (!i.IsPassword) {
      object p;
      if (e.TryGetCurrentPattern(ValuePattern.Pattern, out p)) value = ((ValuePattern)p).Current.Value ?? "";
      else if (e.TryGetCurrentPattern(TextPattern.Pattern, out p)) value = ((TextPattern)p).DocumentRange.GetText(4000);
      if (value != null && value.Length > 4000) value = value.Substring(0, 4000);
    }
    b.Append("{\"name\":"); Str(b, i.Name); b.Append(",\"type\":"); Str(b, Kind(i.ControlType));
    b.Append(",\"password\":").Append(i.IsPassword ? "true" : "false").Append(",\"value\":"); Str(b, value);
  }
  static bool Same(AutomationElement e, double x, double y, double w, double h, string name, string type) {
    var i = e.Current;
    if (Kind(i.ControlType) != type) return false;
    var r = i.BoundingRectangle;
    if (r.IsEmpty) return false;
    bool near = Math.Abs(r.X - x) <= 3 && Math.Abs(r.Y - y) <= 3 && Math.Abs(r.Width - w) <= 6 && Math.Abs(r.Height - h) <= 6;
    return near && (i.Name ?? "") == name;
  }
  // The control itself, or null, looking up from whatever is at this point.
  static AutomationElement Under(double px, double py, double x, double y, double w, double h, string name, string type) {
    var e = AutomationElement.FromPoint(new System.Windows.Point(px, py));
    for (int n = 0; n < 12 && e != null; n++) {
      if (Same(e, x, y, w, h, name, type)) return e;
      e = TreeWalker.ControlViewWalker.GetParent(e);
    }
    return null;
  }
  // The middle of a link that wraps over two lines can be empty, so other points are tried too.
  static readonly double[,] Tries = { { .5, .5 }, { .25, .25 }, { .75, .75 }, { .25, .75 }, { .75, .25 }, { .1, .5 }, { .9, .5 } };
  public static string Spot(double x, double y, double w, double h, string name, string type) {
    for (int n = 0; n < 7; n++) {
      double px = Math.Floor(x + w * Tries[n, 0]), py = Math.Floor(y + h * Tries[n, 1]);
      if (Under(px, py, x, y, w, h, name, type) != null) return string.Format(CultureInfo.InvariantCulture, "{{\"ok\":true,\"x\":{0},\"y\":{1}}}", (int)px, (int)py);
    }
    return "{\"ok\":false}";
  }
  // Uses the control through Windows itself. A button that opens a blocking window must not block the reader, so this waits only briefly.
  public static string Press(long hwnd, double x, double y, double w, double h, string name, string type) {
    AutomationElement found = null;
    var root = AutomationElement.FromHandle(new IntPtr(hwnd));
    foreach (var t in Wanted) {
      if (Kind(t) != type) continue;
      foreach (AutomationElement e in root.FindAll(TreeScope.Descendants, new AndCondition(new PropertyCondition(AutomationElement.ControlTypeProperty, t), new PropertyCondition(AutomationElement.NameProperty, name))))
        if (Same(e, x, y, w, h, name, type)) { found = e; break; }
    }
    if (found == null) return "{\"done\":false}";
    object p;
    ThreadStart work = null;
    if (found.TryGetCurrentPattern(InvokePattern.Pattern, out p)) { var q = (InvokePattern)p; work = delegate { try { q.Invoke(); } catch (Exception) { } }; }
    else if (found.TryGetCurrentPattern(TogglePattern.Pattern, out p)) { var q = (TogglePattern)p; work = delegate { try { q.Toggle(); } catch (Exception) { } }; }
    else if (found.TryGetCurrentPattern(SelectionItemPattern.Pattern, out p)) { var q = (SelectionItemPattern)p; work = delegate { try { q.Select(); } catch (Exception) { } }; }
    else if (found.TryGetCurrentPattern(ExpandCollapsePattern.Pattern, out p)) { var q = (ExpandCollapsePattern)p; bool open = q.Current.ExpandCollapseState == ExpandCollapseState.Expanded; work = delegate { try { if (open) q.Collapse(); else q.Expand(); } catch (Exception) { } }; }
    if (work == null) return "{\"done\":false}";
    var thread = new Thread(work); thread.IsBackground = true; thread.Start(); thread.Join(700);
    return "{\"done\":true}";
  }
  // Brings a control that is further down the page into view. Only for an exact name that fits one control, so nothing is guessed.
  public static string Reveal(long hwnd, string name) {
    var root = AutomationElement.FromHandle(new IntPtr(hwnd));
    AutomationElement found = null;
    int count = 0;
    foreach (AutomationElement e in root.FindAll(TreeScope.Descendants, new PropertyCondition(AutomationElement.NameProperty, name, PropertyConditionFlags.IgnoreCase))) {
      var t = e.Current.ControlType;
      if (!Kinds.Has(t) || t == ControlType.Document) continue;
      found = e; count++;
    }
    object p;
    if (count != 1 || !found.TryGetCurrentPattern(ScrollItemPattern.Pattern, out p)) return "{\"done\":false,\"count\":" + count + "}";
    ((ScrollItemPattern)p).ScrollIntoView();
    return "{\"done\":true,\"count\":1}";
  }
  // Icons and labels inside a button carry no useful name, so the enclosing button is reported too.
  public static string At(double x, double y) {
    var e = AutomationElement.FromPoint(new System.Windows.Point(x, y));
    var b = new StringBuilder();
    Describe(b, e);
    b.Append(",\"names\":["); Str(b, e.Current.Name);
    var up = e;
    for (int n = 0; n < 2; n++) {
      up = TreeWalker.ControlViewWalker.GetParent(up);
      if (up == null) break;
      var t = up.Current.ControlType;
      if (t == ControlType.Button || t == ControlType.Hyperlink || t == ControlType.MenuItem || t == ControlType.SplitButton || t == ControlType.ListItem) { b.Append(','); Str(b, up.Current.Name); }
    }
    return b.Append("]}").ToString();
  }
}
'@
  $fast = $true
} catch { [Console]::Error.WriteLine("The fast reader is not available: $($_.Exception.Message)") }

$AE = [System.Windows.Automation.AutomationElement]
$CT = [System.Windows.Automation.ControlType]
$wanted = @($CT::Button, $CT::CheckBox, $CT::ComboBox, $CT::Edit, $CT::Hyperlink, $CT::ListItem, $CT::MenuItem, $CT::RadioButton, $CT::TabItem, $CT::TreeItem, $CT::SplitButton, $CT::Document, $CT::DataItem, $CT::Slider)
$conditions = $wanted | ForEach-Object { New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, $_) }
$condition = New-Object System.Windows.Automation.AndCondition(
  (New-Object System.Windows.Automation.OrCondition([System.Windows.Automation.Condition[]]$conditions)),
  (New-Object System.Windows.Automation.PropertyCondition($AE::IsOffscreenProperty, $false)))
$onscreen = New-Object System.Windows.Automation.PropertyCondition($AE::IsOffscreenProperty, $false)
$readable = New-Object System.Windows.Automation.AndCondition((New-Object System.Windows.Automation.PropertyCondition($AE::IsTextPatternAvailableProperty, $true)), $onscreen, (New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, $CT::Document)))
$labelCondition = New-Object System.Windows.Automation.AndCondition((New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, $CT::Text)), $onscreen)
$cache = New-Object System.Windows.Automation.CacheRequest
foreach ($p in $AE::NameProperty, $AE::ControlTypeProperty, $AE::BoundingRectangleProperty, $AE::IsEnabledProperty, $AE::AutomationIdProperty) { $cache.Add($p) }

function Info($e) {
  $i = $e.Cached; $r = $i.BoundingRectangle
  if ($r.IsEmpty -or $r.Width -lt 2 -or $r.Height -lt 2) { return $null }
  @{ name = "$($i.Name)"; id = "$($i.AutomationId)"; type = $i.ControlType.ProgrammaticName -replace '^ControlType\.', ''; enabled = $i.IsEnabled
     x = [int]$r.X; y = [int]$r.Y; w = [int]$r.Width; h = [int]$r.Height }
}
$awake = @{}
function Get-Controls([long]$hwnd) {
  $root = $AE::FromHandle([IntPtr]$hwnd)
  $list = Read-Controls $root
  # Chrome, Edge and Electron only build their page's control list after the first request, so wait for it once.
  $first = -not $awake[$hwnd]; $awake[$hwnd] = $true
  if ($first -and $root.Current.ClassName -like 'Chrome_WidgetWin_*' -and -not ($list | Where-Object { $_.type -eq 'Document' })) {
    for ($n = 0; $n -lt 8; $n++) {
      Start-Sleep -Milliseconds 150
      $before = $list.Count; $list = Read-Controls $root
      if (($list | Where-Object { $_.type -eq 'Document' }) -and $list.Count -eq $before) { break }
    }
  }
  , $list
}
function Read-Controls($root) {
  $scope = $cache.Activate()
  try { $all = $root.FindAll([System.Windows.Automation.TreeScope]::Descendants, $condition) } finally { $scope.Dispose() }
  $list = New-Object System.Collections.ArrayList
  foreach ($e in $all) { $o = Info $e; if ($o) { [void]$list.Add($o); if ($list.Count -ge 600) { break } } }
  , $list
}
# What a person would read in the window: its name, the focused field, the controls and the visible text.
function Get-Snapshot([long]$hwnd, [int]$max) {
  $root = $AE::FromHandle([IntPtr]$hwnd)
  $controls = Get-Controls $hwnd
  $text = ''
  $doc = $root.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $readable)
  if ($doc) {
    try {
      $pattern = $doc.GetCurrentPattern([System.Windows.Automation.TextPattern]::Pattern)
      foreach ($range in $pattern.GetVisibleRanges()) { $text += $range.GetText($max - $text.Length) + "`n"; if ($text.Length -ge $max) { break } }
    } catch { }
  }
  if (-not $text.Trim()) {
    $scope = $cache.Activate()
    try { $labels = $root.FindAll([System.Windows.Automation.TreeScope]::Descendants, $labelCondition) } finally { $scope.Dispose() }
    foreach ($l in $labels) { $text += "$($l.Cached.Name)`n"; if ($text.Length -ge $max) { break } }
  }
  if ($text.Length -gt $max) { $text = $text.Substring(0, $max) }
  $focus = $null; try { $focus = Describe ($AE::FocusedElement) } catch { }
  @{ title = "$($root.Current.Name)"; controls = $controls; text = $text; focused = $focus }
}
function Describe($e) {
  $i = $e.Current
  $value = $null
  if (-not $i.IsPassword) {
    $p = $null
    if ($e.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$p)) { $value = "$($p.Current.Value)" }
    elseif ($e.TryGetCurrentPattern([System.Windows.Automation.TextPattern]::Pattern, [ref]$p)) { $value = "$($p.DocumentRange.GetText(4000))" }
    if ($value -and $value.Length -gt 4000) { $value = $value.Substring(0, 4000) }
  }
  @{ name = "$($i.Name)"; type = $i.ControlType.ProgrammaticName -replace '^ControlType\.', ''; password = [bool]$i.IsPassword; value = $value }
}

[Console]::Out.WriteLine(('{"ready":true,"fast":' + $fast.ToString().ToLower() + '}')); [Console]::Out.Flush()
while ($null -ne ($line = [Console]::In.ReadLine())) {
  if (-not $line.Trim()) { continue }
  $id = 0
  try {
    $q = $line | ConvertFrom-Json; $id = $q.id; $out = $null
    if ($fast) {
      $json = switch ($q.op) {
        'controls' { [AnansiReader]::Controls($q.hwnd) }
        'snapshot' { [AnansiReader]::Snapshot($q.hwnd, $q.max) }
        'labels' { [AnansiReader]::Words($q.hwnd) }
        'at' { [AnansiReader]::At($q.x, $q.y) }
        'focused' { [AnansiReader]::Focused() }
        'spot' { [AnansiReader]::Spot($q.x, $q.y, $q.w, $q.h, $q.name, $q.type) }
        'press' { [AnansiReader]::Press($q.hwnd, $q.x, $q.y, $q.w, $q.h, $q.name, $q.type) }
        'reveal' { [AnansiReader]::Reveal($q.hwnd, $q.name) }
        'chat' { [AnansiReader]::Chat($q.hwnd, $q.max) }
        'presslast' { [AnansiReader]::PressLast($q.hwnd, $q.name) }
        'caret' { [AnansiReader]::Caret($q.find, $q.start, $q.length, $q.end) }
        default { $null }
      }
      if ($json) { [Console]::Out.WriteLine('{"id":' + $id + ',"ok":true,"result":' + $json + '}'); [Console]::Out.Flush(); continue }
    }
    switch ($q.op) {
      'controls' { $out = Get-Controls $q.hwnd }
      'snapshot' { $out = Get-Snapshot $q.hwnd $q.max }
      'at' {
        $e = $AE::FromPoint((New-Object System.Windows.Point($q.x, $q.y))); $out = Describe $e
        # Icons and labels inside a button carry no useful name, so report the enclosing button too.
        $walker = [System.Windows.Automation.TreeWalker]::ControlViewWalker; $p = $e; $names = @($out.name)
        for ($n = 0; $n -lt 2; $n++) { $p = $walker.GetParent($p); if (-not $p) { break }; $d = Describe $p; if (@('Button', 'Hyperlink', 'MenuItem', 'SplitButton', 'ListItem') -contains $d.type) { $names += $d.name } }
        $out.names = $names
      }
      'focused' { $out = Describe ($AE::FocusedElement) }
      'apps' { $out = @(Get-StartApps | ForEach-Object { @{ name = $_.Name; id = $_.AppID } }) }
      'folder' {
        # Every folder that is open in File Explorer, with what is selected in it.
        if (-not ('Anansi.Title' -as [type])) { Add-Type -Namespace Anansi -Name Title -MemberDefinition '[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, System.Text.StringBuilder s, int n);' }
        $out = @((New-Object -ComObject Shell.Application).Windows() | ForEach-Object {
          try {
            $self = $_.Document.Folder.Self
            if ($self -and $self.IsFileSystem) {
              $t = New-Object System.Text.StringBuilder 400; [void][Anansi.Title]::GetWindowText([IntPtr][long]$_.HWND, $t, 400)
              @{ hwnd = [long]$_.HWND; folder = "$($self.Path)"; name = "$($_.LocationName)"; title = $t.ToString(); picked = @($_.Document.SelectedItems() | Select-Object -First 2000 | ForEach-Object { "$($_.Path)" }) }
            }
          } catch { }
        })
      }
      'launch' { Start-Process -FilePath "shell:AppsFolder\$($q.app)"; $out = 'ok' }
      default { throw "Unknown op $($q.op)" }
    }
    $reply = @{ id = $id; ok = $true; result = $out }
  } catch { $reply = @{ id = $id; ok = $false; error = "$($_.Exception.Message)" } }
  [Console]::Out.WriteLine((ConvertTo-Json $reply -Compress -Depth 6)); [Console]::Out.Flush()
}
