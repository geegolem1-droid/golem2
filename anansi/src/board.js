// The clipboard, borrowed for a moment. What the person had copied comes back afterwards: text, formatting and pictures.
var MOST_BYTES = 30e6;
function createBoard({ clipboard, ClipboardItem }) {
  const write = async (parts) => { if (Object.keys(parts).length) await clipboard.write([new ClipboardItem(parts)]); };
  return {
    readText: () => clipboard.readText().catch(() => ''),
    writeText: (text) => clipboard.writeText(String(text)),
    async save() {
      const parts = {};
      let size = 0;
      try {
        for (const item of await clipboard.read()) for (const type of item.types) {
          if (parts[type]) continue;
          const blob = await item.getType(type).catch(() => null);
          if (!blob?.arrayBuffer || (size += blob.size) > MOST_BYTES) continue;
          parts[type] = new Blob([await blob.arrayBuffer()], { type }); // A copy, because the original goes away with the next write.
        }
      } catch { /* Something else is using the clipboard, or it holds nothing that can be read. */ }
      return parts;
    },
    async restore(parts) {
      if (!Object.keys(parts).length) return clipboard.clear();
      try { await write(parts); } catch {
        const text = parts['text/plain'];
        if (text) await clipboard.writeText(await text.text()); else clipboard.clear();
      }
    },
  };
}
module.exports = { createBoard };
