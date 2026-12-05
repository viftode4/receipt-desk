// Registers the desk's operations with the agent runtime. Each wraps App.page, the same
// functions the page's forms call. All five only read and compute, so none is "write" or
// "irreversible". Import the page script by the same URL the page uses.
import { App } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    for (const def of [
      SiteActions.state(), SiteActions.covering(), SiteActions.code(), SiteActions.bilinear(), SiteActions.recheck(),
    ]) {
      actions.register(def);
    }
  }

  static state() {
    return {
      name: "get_site_state",
      description: "Read what the desk can check, its size limits, the example witnesses and the ledger of records (id, table, row, previous best, claimed value, whether a witness is bundled). Call it before answering about the ledger or limits. Changes nothing.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static covering() {
    return {
      name: "verify_covering",
      description: "Exactly check a covering design: blocks of k points from v points such that every t-subset lies in some block. Pass the full block list as text. Returns valid true/false, counts, the first uncovered t-subset, and with claimedBlocks whether the witness supports 'C(v,k,t) <= claimedBlocks'. Computed by plain code, not a model. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["v", "k", "t", "blocks"],
        properties: {
          v: { type: "integer", minimum: 2, maximum: 200, description: "Number of points." },
          k: { type: "integer", minimum: 1, maximum: 60, description: "Block size." },
          t: { type: "integer", minimum: 1, maximum: 8, description: "Subset size to cover." },
          blocks: { type: "string", maxLength: 400000, description: "Blocks as text: points separated by spaces or commas, blocks separated by newlines or semicolons." },
          base: { type: "integer", enum: [0, 1], description: "Smallest point label, 0 (default) or 1." },
          claimedBlocks: { type: "integer", minimum: 1, description: "Optional: the claimed upper bound on the number of blocks." },
        },
      },
      execute: (a) => App.page.verifyCovering(a),
    };
  }

  static code() {
    return {
      name: "verify_linear_code",
      description: "Exactly compute the length, dimension and minimum distance of a linear code over GF(2) or GF(3) from a generator matrix, by checking every nonzero codeword. Refuses more than 6 million codewords. With claimedD it says whether d >= claimedD. Computed by plain code. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["q", "matrix"],
        properties: {
          q: { type: "integer", enum: [2, 3], description: "Field size." },
          matrix: { type: "string", maxLength: 100000, description: "Generator matrix, one row per line (digits like 1011, or numbers separated by spaces/commas)." },
          claimedD: { type: "integer", minimum: 1, description: "Optional: the claimed minimum distance." },
        },
      },
      execute: (a) => App.page.verifyLinearCode(a),
    };
  }

  static bilinear() {
    return {
      name: "verify_bilinear_rank",
      description: "Exactly check that a list of rank-one terms computes the product of two length-n polynomials, mod x^n ('truncated') or mod x^n-1 ('cyclic'), over GF(2) or GF(3), and report the rank (number of terms). GF(2) lines are 'A B C' hex bitmasks (bit i = coefficient of x^i). GF(3) lines are three digit strings 'a b c' of length n, or 'a0,a1,..|b0,..|c0,..'. Checking all n*n basis pairs is a complete proof. With claimedRank it says whether rank <= claimedRank. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["q", "n", "mode", "scheme"],
        properties: {
          q: { type: "integer", enum: [2, 3] },
          n: { type: "integer", minimum: 2, maximum: 30 },
          mode: { type: "string", enum: ["truncated", "cyclic"] },
          scheme: { type: "string", maxLength: 200000, description: "One term per line." },
          claimedRank: { type: "integer", minimum: 1, description: "Optional: the claimed upper bound on the rank." },
        },
      },
      execute: (a) => App.page.verifyBilinear(a),
    };
  }

  static recheck() {
    return {
      name: "recheck_record",
      description: "Re-run the bundled witness of one ledger record through the verifier. Take the id from get_site_state; only records with witnessBundled true can be re-checked. Returns the verdict, the witness hash and whether it beats the previous best. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["id"],
        properties: { id: { type: "integer", minimum: 0, maximum: 500, description: "Record id from get_site_state." } },
      },
      execute: (a) => App.page.recheckRecord(a.id),
    };
  }
}

export const registerActions = SiteActions.registerActions;
