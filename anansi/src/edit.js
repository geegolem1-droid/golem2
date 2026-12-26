var WORDS = /\s+|[\p{L}\p{N}'’]+|[^\s\p{L}\p{N}]/gu;
function pieces(from, to) {
  const a = from.match(WORDS) || [], b = to.match(WORDS) || [];
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const p = a.slice(head, a.length - tail), q = b.slice(head, b.length - tail);
  const n = p.length, m2 = q.length;
  const out = [];
  let at = a.slice(0, head).join("").length;
  if (!n && !m2) return out;
  if (n * m2 > 2e6) return [{ start: at, remove: p.join("").length, add: q.join("") }];
  const best = Array.from({ length: n + 1 }, () => new Uint16Array(m2 + 1));
  for (let i2 = n - 1; i2 >= 0; i2--) for (let j = m2 - 1; j >= 0; j--) best[i2][j] = p[i2] === q[j] ? best[i2 + 1][j + 1] + 1 : Math.max(best[i2 + 1][j], best[i2][j + 1]);
  let open = null;
  const change = () => open ||= { start: at, remove: 0, add: "" };
  for (let i2 = 0, j = 0; i2 < n || j < m2; ) {
    if (i2 < n && j < m2 && p[i2] === q[j]) {
      if (open) {
        out.push(open);
        open = null;
      }
      at += p[i2].length;
      i2++;
      j++;
    } else if (j < m2 && (i2 >= n || best[i2][j + 1] >= best[i2 + 1][j])) {
      change().add += q[j++];
    } else {
      change().remove += p[i2].length;
      at += p[i2++].length;
    }
  }
  if (open) out.push(open);
  const joined = [];
  for (const c of out) {
    const last = joined[joined.length - 1];
    const gap = last && from.slice(last.start + last.remove, c.start);
    if (last && /^\s+$/.test(gap) && last.remove && c.remove) {
      last.add += gap + c.add;
      last.remove = c.start + c.remove - last.start;
    } else joined.push({ ...c });
  }
  return joined;
}
function spaced(text, prev, next) {
  const word = /[\p{L}\p{N}]/u;
  const left = prev && /[^\s([{"“‘'\-/]/u.test(prev) && /^[\p{L}\p{N}("“]/u.test(text) ? " " : "";
  const right = next && word.test(next) && /\S$/.test(text) && !/[-/]$/.test(text) ? " " : "";
  return left + text + right;
}
var asksToWipe = (text) => /\b(rewrite|overwrite|translate|start over|from scratch|clear|erase|wipe)\b|\b(delete|remove|replace)\b.*\b(all|everything|whole|entire|paragraph|text)\b/i.test(String(text || ""));
module.exports = { pieces, spaced, asksToWipe };
