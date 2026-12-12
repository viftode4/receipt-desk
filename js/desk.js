// The desk's operations over the verifiers and the bundled data. No DOM: the page, the
// site actions, the bridge (other sites' agents) and the tests all use this class.
import { Verify } from "./verify.js";

import { prove } from "./general.js";
export class Desk {
  static ROOT = new URL("../", import.meta.url);
  static cache = {};
  static RECHECK_DESCRIPTION = "Re-run one bundled ledger witness. Pass the known id, or the exact ledger row (e.g. T11 truncated) with the claimed value (e.g. 34) if there is more than one entry. Returns the browser verification receipt and the witness link.";
  static RECHECK_PROPERTIES = {
    id: { type: "integer", minimum: 0, maximum: 500, description: "Known ledger record ID." },
    row: { type: "string", minLength: 1, maxLength: 120, description: "Exact ledger row. Binary rows omit the field. Ternary rows end in 'over F3'." },
    claimed: { type: "integer", minimum: 1, description: "Claimed bound, to distinguish entries for the same row." },
  };

  static receiptUrl(id) {
    return new URL(`#record-${id}`, Desk.ROOT).href;
  }

  static async json(path) {
    if (!Desk.cache[path]) {
      const r = await fetch(new URL(path, Desk.ROOT));
      if (!r.ok) { throw new Error(`${path}: HTTP ${r.status}`); }
      Desk.cache[path] = await r.json();
    }
    return Desk.cache[path];
  }

  static async text(path) {
    const r = await fetch(new URL(path, Desk.ROOT));
    if (!r.ok) { throw new Error(`${path}: HTTP ${r.status}`); }
    return r.text();
  }

  /** What the desk can check, its limits, and the records it holds. */
  static async state() {
    const records = await Desk.json("data/records.json");
    const examples = await Desk.json("data/examples.json");
    return {
      verifiers: {
        verify_covering: "covering design C(v,k,t) <= b: blocks of k points from v, every t-subset inside a block. For generalized designs pass m>t, base 1, v<=100, k<=30, space-separated rows divided by newlines or semicolons. Each m-set must meet some block in at least t points.",
        verify_linear_code: "linear code over GF(2) or GF(3): rank and exact minimum distance from a generator matrix",
        verify_bilinear_rank: "polynomial multiplication mod x^n or x^n-1 over GF(2) or GF(3): rank <= R from a list of rank-one terms",
      },
      limits: Verify.LIMITS,
      examples: Object.entries(examples).map(([id, e]) => ({ id, title: e.title })),
      records: records.map((r, id) => ({
        id, table: r.table, row: r.row, previousBest: r.previousBest, claimed: r.claimed,
        witnessBundled: Boolean(r.witness), publishedTo: r.publishedTo, utc: r.utc, note: r.note || null,
      })),
      howToTrust: "Send a witness, not a claim. Every verdict is computed by plain code in this page; no model decides it.",
    };
  }

  static async covering(a) {
    if (a.m !== undefined) {
      const {v,k,t,m,blocks,base,claimedBlocks}=a;
      if (![v,k,t,m].every(Number.isInteger) || base!==1 || t<1 || t>k || k>30 || k>v ||
          m<=t || m>v || v>100 || typeof blocks!=="string" || blocks.length>20000 ||
          blocks.trim().split(/[;\n]/).length>200 ||
          (claimedBlocks!==undefined && (!Number.isSafeInteger(claimedBlocks)||claimedBlocks<1))) {
        return {ok:false,reason:"Use 1-based blocks, 1 ≤ t ≤ k ≤ 30, k ≤ v ≤ 100, t < m ≤ v, up to 200 rows and 20,000 characters."};
      }
      try {
        const r=prove({v,k,t,m,text:blocks.replaceAll(";", "\n")},2000000);
        return {ok:true,kind:"generalized",v,k,t,m,base,...r,claimedBlocks:claimedBlocks??null,
          supportsClaim:r.valid && (claimedBlocks===undefined || r.blocks<=claimedBlocks),
          witnessSha256:await Verify.sha256(blocks)};
      } catch(error) { return {ok:false,reason:error.message}; }
    }

    const blocks = Verify.parseBlocks(a.blocks);
    const res = Verify.covering({ v: a.v, k: a.k, t: a.t, blocks, base: a.base ?? 0, claimedBlocks: a.claimedBlocks ?? null });
    if (res.ok) { res.witnessSha256 = await Verify.sha256(a.blocks); }
    return res;
  }

  static async linearCode(a) {
    const res = Verify.linearCode({ q: a.q, matrix: Verify.parseMatrix(a.matrix), claimedD: a.claimedD ?? null });
    if (res.ok) { res.witnessSha256 = await Verify.sha256(a.matrix); }
    return res;
  }

  static async bilinear(a) {
    const res = Verify.bilinear({ q: a.q, n: a.n, mode: a.mode, text: a.scheme.replaceAll(";", "\n"), claimedRank: a.claimedRank ?? null });
    if (res.ok) { res.witnessSha256 = await Verify.sha256(a.scheme); }
    return res;
  }

  /** Re-run the bundled witness of one record through the verifier. */
  static async recheck(id, row, claimed) {
    const records = await Desk.json("data/records.json");
    if (id === undefined) {
      if (!row?.trim()) { return { ok: false, reason: "Supply a ledger record ID or an exact row name." }; }
      const name = row.trim().toLowerCase();
      const matches = records.flatMap((record, index) =>
        record.row.toLowerCase() === name && (claimed === undefined || record.claimed === claimed) ? [index] : []);
      if (matches.length !== 1) {
        return { ok: false, reason: matches.length
          ? `Several entries match ${row}. Specify the claimed value: ${matches.map((index) => records[index].claimed).join(", ")}.`
          : `No entry matches ${row}${claimed === undefined ? "" : ` with claimed value ${claimed}`}.` };
      }
      [id] = matches;
    } else if (row !== undefined || claimed !== undefined) {
      return { ok: false, reason: "Supply either a known record ID or a row and optional claimed value." };
    }
    const rec = records[id];
    if (!rec) { return { ok: false, reason: `No record ${id}; ids are 0..${records.length - 1}.` }; }
    if (!rec.witness) {
      return { ok: false, reason: `Record ${id} (${rec.row}) has no bundled witness. ${rec.note || ""}`.trim() };
    }
    const text = await Desk.text(rec.witness.file);
    const res = Verify.bilinear({ q: rec.witness.q, n: rec.witness.n, mode: rec.witness.mode, text, claimedRank: rec.claimed });
    if (res.ok) {
      res.witnessSha256 = await Verify.sha256(text);
      res.record = { id, table: rec.table, row: rec.row, previousBest: rec.previousBest, claimed: rec.claimed, publishedTo: rec.publishedTo };
      res.improvesPreviousBest = res.supportsClaim && rec.claimed < rec.previousBest;
      res.receiptUrl = Desk.receiptUrl(id);
      res.witnessUrl = new URL(rec.witness.file, Desk.ROOT).href;
    }
    return res;
  }

  static async example(id) {
    const ex = await Desk.json("data/examples.json");
    return ex[id] ? { ok: true, id, ...ex[id] } : { ok: false, reason: `Unknown example ${id}.` };
  }
}
