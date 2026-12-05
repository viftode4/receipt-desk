// The desk's operations over the verifiers and the bundled data. No DOM: the page, the
// site actions, the bridge (other sites' agents) and the tests all use this class.
import { Verify } from "./verify.js";

export class Desk {
  static ROOT = new URL("../", import.meta.url);
  static cache = {};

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
        verify_covering: "covering design C(v,k,t) <= b: blocks of k points from v, every t-subset inside a block",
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
    const res = Verify.bilinear({ q: a.q, n: a.n, mode: a.mode, text: a.scheme, claimedRank: a.claimedRank ?? null });
    if (res.ok) { res.witnessSha256 = await Verify.sha256(a.scheme); }
    return res;
  }

  /** Re-run the bundled witness of one record through the verifier. */
  static async recheck(id) {
    const records = await Desk.json("data/records.json");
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
    }
    return res;
  }

  static async example(id) {
    const ex = await Desk.json("data/examples.json");
    return ex[id] ? { ok: true, id, ...ex[id] } : { ok: false, reason: `Unknown example ${id}.` };
  }
}
