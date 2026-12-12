// Read explicit mathematical notation from the visitor's message only.
// Never infer a requested bound from the number of submitted rows.
const invalid = "Check stopped. Give one covering question, for example C(6,3,2,3) ≤ 2.";
const integer = /^\d+(?!\w|[.,]\d|\s*[-+*/^×÷−])/;

export function parseQuestion(text) {
  const values = {};
  let error = false;
  function set(key, value) {
    if (value !== null && !Number.isSafeInteger(value)) error = true;
    if (Object.hasOwn(values, key) && values[key] !== value) error = true;
    values[key] = value;
  }
  for (const match of text.matchAll(/\bC\s*\(/gi)) {
    const tail = text.slice(match.index + match[0].length);
    const tuple = tail.match(/^(\s*\d+(?:\s*,\s*\d+){2,3}\s*)\)/);
    if (!tuple) return { error: invalid };
    const [v,k,t,m] = tuple[1].split(",").map(Number);
    set("v",v); set("k",k); set("t",t); set("m",m ?? null);
    const suffix = tail.slice(tuple[0].length).trimStart();
    const bound = suffix.match(/^(?:≤|<=|\\leq?\b)\s*/);
    if (bound) {
      const n = suffix.slice(bound[0].length).match(integer);
      if (!n) return { error: invalid };
      set("claimedBlocks",Number(n[0]));
    } else if (/^[<>=≥≠]|^\\(?:ge|lt|gt)/.test(suffix)) {
      return { error: invalid };
    }
  }
  for (const match of text.matchAll(/\b(v|k|t|m|base|claimedBlocks)\s*=\s*/gi)) {
    const value = text.slice(match.index+match[0].length).match(integer);
    if (!value) return { error: invalid };
    const field = match[1].toLowerCase();
    set(field === "claimedblocks" ? "claimedBlocks" : field, Number(value[0]));
  }
  for (const match of text.matchAll(/\b(?:at most|no more than|upper bound of)\s+(\d+)\s+blocks?\b/gi)) {
    set("claimedBlocks", Number(match[1]));
  }
  for (const match of text.matchAll(/\bbase\s+([01])\b|\b([01])-based\b/gi)) {
    set("base",Number(match[1] ?? match[2]));
  }
  return error ? {error:invalid} : values;
}

let question = {};
export function bindQuestion(text) { question = parseQuestion(text); }

export function checkQuestion(args, expected = question) {
  if (expected.error) return {error:expected.error};
  const fields = [];
  for (const [field, value] of Object.entries(expected)) {
    const actual = field === "base" && args.m === undefined ? args.base ?? 0 : args[field] ?? null;
    const label = field === "claimedBlocks" ? "block bound" : field;
    if (actual !== value) {
      const describe = x => x === null ? "omitted" : String(x);
      return { error: `Check stopped. Your question has ${label} ${describe(value)}. The provider sent ${label} ${describe(actual)}.` };
    }
    fields.push(value === null ? "ordinary covering" : `${label} ${value}`);
  }
  return {fields};
}
