// The reads this site shares with other agent sites, through its action bridge. The
// bridge frame has no page, so it uses js/desk.js (no DOM) directly. The results are pure
// computation over public data, so every origin may call them.
import { Desk } from "../js/desk.js";

class BridgeActions {
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register(BridgeActions.read("get_site_state", "Read what the desk can check, its limits, example witnesses and the ledger of records. Changes nothing.", {}, [], () => Desk.state()));
    actions.register(BridgeActions.read("verify_covering", "For generalized designs pass m and base 1. Otherwise exactly check a covering design (blocks of k points from v; every t-subset inside a block). Pass blocks as text. Changes nothing.", {
      v: { type: "integer", minimum: 2, maximum: 200 }, k: { type: "integer", minimum: 1, maximum: 60 }, m: { type: "integer", minimum: 2, maximum: 100, description: "Generalized only. Each m-set must share at least t points with a block. Use m>t, base 1, v<=100, k<=30, space-separated points, newline or semicolon between blocks." }, t: { type: "integer", minimum: 1, maximum: 30 },
      blocks: { type: "string", maxLength: 400000 }, base: { type: "integer", enum: [0, 1] }, claimedBlocks: { type: "integer", minimum: 1 },
    }, ["v", "k", "t", "blocks"], (a) => Desk.covering(a)));
    actions.register(BridgeActions.read("verify_linear_code", "Exactly compute n, k and minimum distance of a GF(2)/GF(3) linear code from a generator matrix. Changes nothing.", {
      q: { type: "integer", enum: [2, 3] }, matrix: { type: "string", maxLength: 100000 }, claimedD: { type: "integer", minimum: 1 },
    }, ["q", "matrix"], (a) => Desk.linearCode(a)));
    actions.register(BridgeActions.read("verify_bilinear_rank", "Exactly check a bilinear-rank scheme for polynomial multiplication mod x^n or x^n-1 over GF(2)/GF(3). Changes nothing.", {
      q: { type: "integer", enum: [2, 3] }, n: { type: "integer", minimum: 2, maximum: 30 }, mode: { type: "string", enum: ["truncated", "cyclic"] },
      scheme: { type: "string", maxLength: 200000 }, claimedRank: { type: "integer", minimum: 1 },
    }, ["q", "n", "mode", "scheme"], (a) => Desk.bilinear(a)));
    actions.register(BridgeActions.read("recheck_record", Desk.RECHECK_DESCRIPTION, Desk.RECHECK_PROPERTIES, [],
      ({ id, row, claimed }) => Desk.recheck(id, row, claimed)));
  }

  static read(name, description, properties, required, execute) {
    return {
      name, description, effect: "read", availability: "bridge", callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", additionalProperties: false, properties, required },
      execute,
    };
  }
}

export const registerActions = BridgeActions.registerActions;
