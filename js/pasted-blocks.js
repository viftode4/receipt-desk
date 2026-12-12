// Bind only numeric rows that were actually pasted in the current chat turn.
// A provider can change delimiters, but never the order, multiplicity or digits.
function splitRows(text) {
  return text.replace(/\r\n?/g, "\n").split(/[;\n]/).map(row => row.trim())
    .filter(Boolean);
}

function readRows(text) {
  return splitRows(text).map(row => /^\d+(?:(?:\s*,\s*|\s+)\d+)*$/.test(row)
      ? row.split(/[\s,]+/).join(" ") : null);
}

export function pastedBlocks(text) {
  const lines = readRows(text);
  // A line like "my blocks: 1 2 3" alongside "4 5 6" must never be
  // silently discarded. Allow a C(...) parameter list in the question.
  if (splitRows(text).some((line, i) => lines[i] === null &&
      /\d[\s,|]+\d/.test(line.replace(/\bC\s*\([\d,\s]+\)/gi, "")))) {
    return { ambiguous: true };
  }
  const start = lines.findIndex(Boolean);
  if (start < 0) return null;
  const rows = lines.slice(start);
  while (rows.at(-1) === null) rows.pop();
  if (rows.includes(null)) return { ambiguous: true };
  return { rows };
}

export function compareBlocks(source, blocks) {
  if (!source) return { status: "unbound" };
  if (source.ambiguous) return { status: "ambiguous" };
  const received = typeof blocks === "string" ? readRows(blocks) : [];
  const expected = source.rows;
  for (let i = 0; i < Math.max(expected.length, received.length); i++) {
    if (expected[i] !== received[i]) {
      return { status: "changed", row: i + 1, pasted: expected[i] ?? "missing",
        received: received[i] ?? (i < received.length ? "unreadable" : "missing") };
    }
  }
  return { status: "matched", count: expected.length };
}

// This extra comparison copy stays in the page, separate from the sent message.
// The entry point and the site actions load the same module instance.
let pending = null;
let current = null;

export function rememberPaste(text, draft, replacing) {
  const source = pastedBlocks(text);
  if (replacing) pending = null;
  if (!source) return;
  pending = { source: pending ? { ambiguous: true } : source, draft: draft.trim() };
}

export function bindTurn(message) {
  current = pending && (pending.draft === message.trim() ? pending.source : { ambiguous: true });
  pending = null;
}

export function resetPaste() { pending = current = null; }
export function compareTurn(blocks) { return compareBlocks(current, blocks); }
