// Exact verifiers. Pure functions: no DOM, no network, no model. The page, the agents'
// site actions and the node tests all call this one module.
// Every verifier returns {ok, valid, ...}: ok=false means the input could not be read
// (nothing was checked); valid=true means the witness proves the stated property.

export class Verify {
  static LIMITS = { coverTuples: 30_000_000, codewords: 6_000_000, bilinearRank: 400 };

  static fail(reason) {
    return { ok: false, reason };
  }

  static async sha256(text) {
    const data = new TextEncoder().encode(text);
    const digest = await globalThis.crypto.subtle.digest("SHA-256", data);
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  static binom(n, k) {
    let r = 1;
    for (let i = 1; i <= k; i++) {
      r = (r * (n - k + i)) / i;
    }
    return Math.round(r);
  }

  // ---- 1. covering design C(v,k,t): every t-subset of v points lies in some block ----

  /**
   * Parse "0 1 2 3, 4 5 6 7" or one block per line. Points are integers.
   */
  static parseBlocks(text) {
    const blocks = String(text).split(/[\n;|]+/).map((l) => l.trim()).filter(Boolean)
      .map((l) => l.split(/[\s,]+/).filter(Boolean).map(Number));
    return blocks;
  }

  /**
   * Check that blocks (arrays of points) form a (v,k,t) covering: each block has k
   * distinct points in [base, base+v), and every t-subset of the v points lies in a block.
   * Claim: claimedBlocks, if given, must be >= blocks.length for the claim "C(v,k,t) <= claimedBlocks".
   */
  static covering({ v, k, t, blocks, base = 0, claimedBlocks = null }) {
    if (![v, k, t].every(Number.isInteger) || t < 1 || t > k || k > v) {
      return Verify.fail("Need integers with 1 <= t <= k <= v.");
    }
    if (!Array.isArray(blocks) || blocks.length === 0) {
      return Verify.fail("No blocks given.");
    }
    const total = Verify.binom(v, t);
    if (total * 1 > Verify.LIMITS.coverTuples) {
      return Verify.fail(`C(${v},${t}) = ${total} subsets is above this checker's limit of ${Verify.LIMITS.coverTuples}.`);
    }
    // Pascal-style table for ranking t-subsets (combinatorial number system).
    const C = (n, r) => (r < 0 || n < r ? 0 : Verify.binom(n, r));
    const table = [];
    for (let j = 1; j <= t; j++) {
      table[j] = new Array(v + 1).fill(0).map((_, n) => C(n, j));
    }
    const seen = new Uint8Array(total);
    const bad = [];
    const distinct = new Set();
    let covered = 0;
    const sub = new Array(t);
    for (let bi = 0; bi < blocks.length; bi++) {
      const raw = blocks[bi];
      const pts = raw.map((p) => p - base);
      if (pts.length !== k || pts.some((p) => !Number.isInteger(p) || p < 0 || p >= v) || new Set(pts).size !== k) {
        bad.push(bi);
        continue;
      }
      pts.sort((a, b) => a - b);
      distinct.add(pts.join(","));
      // enumerate t-subsets of this block
      const idx = Array.from({ length: t }, (_, i) => i);
      for (;;) {
        let rank = 0;
        for (let j = 0; j < t; j++) {
          rank += table[j + 1][pts[idx[j]]];
        }
        if (!seen[rank]) {
          seen[rank] = 1;
          covered++;
        }
        let i = t - 1;
        while (i >= 0 && idx[i] === k - t + i) {
          i--;
        }
        if (i < 0) {
          break;
        }
        idx[i]++;
        for (let j = i + 1; j < t; j++) {
          idx[j] = idx[j - 1] + 1;
        }
      }
    }
    let firstUncovered = null;
    if (covered < total && bad.length === 0) {
      // unrank the first uncovered rank
      let r = seen.indexOf(0);
      const out = [];
      for (let j = t; j >= 1; j--) {
        let n = j - 1;
        while (n + 1 <= v - 1 && table[j][n + 1] <= r) {
          n++;
        }
        out.push(n + base);
        r -= table[j][n];
      }
      firstUncovered = out.reverse();
    }
    const valid = bad.length === 0 && covered === total;
    const res = {
      ok: true, kind: "covering", v, k, t, base,
      blocks: blocks.length, distinctBlocks: distinct.size,
      tSubsets: total, covered, uncovered: total - covered,
      malformedBlockIndexes: bad.slice(0, 10), firstUncovered, valid,
      statement: valid ? `C(${v},${k},${t}) <= ${blocks.length}` : null,
    };
    if (claimedBlocks !== null) {
      res.claim = `C(${v},${k},${t}) <= ${claimedBlocks}`;
      res.supportsClaim = valid && blocks.length <= claimedBlocks;
    }
    return res;
  }

  // ---- 2. linear code over GF(2)/GF(3): length, dimension, exact minimum distance ----

  /**
   * Parse a generator matrix: rows separated by newline/;/|, entries as digits
   * ("1011") or separated by spaces/commas.
   */
  static parseMatrix(text) {
    return String(text).split(/[\n;|]+/).map((l) => l.trim()).filter(Boolean).map((l) => {
      const parts = /[\s,]/.test(l) ? l.split(/[\s,]+/) : l.split("");
      return parts.filter((x) => x !== "").map(Number);
    });
  }

  static rankMod(rows, q) {
    const m = rows.map((r) => r.slice());
    const n = m[0].length;
    const inv = (a) => { for (let x = 1; x < q; x++) { if ((a * x) % q === 1) { return x; } } return 0; };
    let rank = 0;
    for (let c = 0; c < n && rank < m.length; c++) {
      let p = rank;
      while (p < m.length && m[p][c] === 0) { p++; }
      if (p === m.length) { continue; }
      [m[rank], m[p]] = [m[p], m[rank]];
      const iv = inv(m[rank][c]);
      m[rank] = m[rank].map((x) => (x * iv) % q);
      for (let r = 0; r < m.length; r++) {
        if (r !== rank && m[r][c] !== 0) {
          const f = m[r][c];
          m[r] = m[r].map((x, j) => (((x - f * m[rank][j]) % q) + q) % q);
        }
      }
      rank++;
    }
    return rank;
  }

  /**
   * Exact minimum distance of the code generated by rows over GF(q), q in {2,3}, by
   * enumerating all q^rank nonzero codewords. claimedD: claim "d >= claimedD".
   */
  static linearCode({ q, matrix, claimedN = null, claimedK = null, claimedD = null }) {
    if (q !== 2 && q !== 3) {
      return Verify.fail("q must be 2 or 3.");
    }
    if (!Array.isArray(matrix) || matrix.length === 0 || matrix[0].length === 0) {
      return Verify.fail("Empty generator matrix.");
    }
    const n = matrix[0].length;
    if (matrix.some((r) => r.length !== n || r.some((x) => !Number.isInteger(x) || x < 0 || x >= q))) {
      return Verify.fail(`Every row needs ${n} entries in 0..${q - 1}.`);
    }
    const k = Verify.rankMod(matrix, q);
    const rows = matrix.length;
    if (Math.pow(q, rows) > Verify.LIMITS.codewords) {
      return Verify.fail(`q^rows = ${Math.pow(q, rows)} codewords is above this checker's limit of ${Verify.LIMITS.codewords}.`);
    }
    // odometer over all coefficient vectors
    const coef = new Array(rows).fill(0);
    const word = new Array(n).fill(0);
    let best = n + 1;
    let bestMsg = null;
    let weight = 0;
    const total = Math.pow(q, rows);
    for (let count = 1; count < total; count++) {
      let i = 0;
      for (;;) {
        // increment coef[i], updating the word incrementally
        coef[i]++;
        const row = matrix[i];
        for (let j = 0; j < n; j++) {
          const old = word[j];
          const nw = (old + row[j]) % q;
          word[j] = nw;
          weight += (nw !== 0) - (old !== 0);
        }
        if (coef[i] < q) { break; }
        coef[i] = 0; // q increments return the word to its previous value
        i++;
      }
      if (weight > 0 && weight < best) {
        best = weight;
        bestMsg = coef.slice();
        if (best === 1) { /* cannot improve */ }
      }
    }
    const zeroCodewordsFromDependent = k < rows;
    const res = {
      ok: true, kind: "linear-code", q, n, k, rowsGiven: rows,
      generatorRowsIndependent: !zeroCodewordsFromDependent,
      minimumDistance: k === 0 ? null : best,
      minimumWeightMessage: bestMsg, codewordsChecked: total - 1,
      valid: true,
      statement: `[${n},${k},${best}]_${q}`,
    };
    if (claimedD !== null) {
      res.claim = `[${claimedN ?? n},${claimedK ?? k}] code over GF(${q}) with d >= ${claimedD}`;
      res.supportsClaim = (claimedN === null || claimedN === n) && (claimedK === null || claimedK === k) && best >= claimedD;
    }
    return res;
  }

  // ---- 3. bilinear (polynomial multiplication) rank over GF(2)/GF(3) ----

  /**
   * Parse a scheme. GF(2) lines: "A B C" hex bitmasks (bit i = coefficient i).
   * GF(3) lines: "a0,a1,..|b0,b1,..|c0,c1,.." or three digit strings "00200000 11010000 ..." (digits 0-2).
   */
  static parseScheme(text, q) {
    const lines = String(text).split("\n").map((l) => l.trim()).filter(Boolean);
    return lines.map((l, i) => {
      if (q === 2) {
        const [A, B, C] = l.split(/\s+/);
        const bits = (h, n) => Array.from({ length: n }, (_, j) => (parseInt(h, 16) >>> j) & 1);
        return { A, B, C, bits };
      }
      const parts = l.includes("|") ? l.split("|").map((s) => s.split(",").map(Number))
        : l.split(/\s+/).map((s) => s.split("").map(Number));
      const [a, b, c] = parts;
      return { a, b, c };
    });
  }

  /**
   * Check that a rank-R scheme computes a*b mod (x^n) [truncated] or mod (x^n - 1) [cyclic]
   * over GF(q). Bilinearity means checking all n*n basis pairs is a complete proof.
   * claimedRank: claim "rank <= claimedRank".
   */
  static bilinear({ q, n, mode, text, claimedRank = null }) {
    if (q !== 2 && q !== 3) { return Verify.fail("q must be 2 or 3."); }
    if (!Number.isInteger(n) || n < 2 || n > 30) { return Verify.fail("n must be an integer in 2..30."); }
    if (mode !== "truncated" && mode !== "cyclic") { return Verify.fail('mode must be "truncated" or "cyclic".'); }
    let terms;
    try {
      const raw = Verify.parseScheme(text, q);
      terms = raw.map((r, idx) => {
        let a, b, c;
        if (q === 2) {
          const hex = /^[0-9a-fA-F]+$/;
          if (!hex.test(r.A || "") || !hex.test(r.B || "") || !hex.test(r.C || "")) { throw new Error(`line ${idx + 1}: expected three hex numbers`); }
          a = r.bits(r.A, n); b = r.bits(r.B, n); c = r.bits(r.C, n);
          for (const [h] of [[r.A], [r.B], [r.C]]) {
            if (parseInt(h, 16) >= 2 ** n) { throw new Error(`line ${idx + 1}: bits beyond position ${n - 1}`); }
          }
        } else {
          ({ a, b, c } = r);
          if (!a || !b || !c || a.length !== n || b.length !== n || c.length !== n || [...a, ...b, ...c].some((x) => !(x === 0 || x === 1 || x === 2))) {
            throw new Error(`line ${idx + 1}: expected three vectors of ${n} digits 0-2 (either 'a,b,c|...' or three digit strings)`);
          }
        }
        return { a, b, c };
      });
    } catch (e) {
      return Verify.fail(String(e.message || e));
    }
    if (terms.length === 0) { return Verify.fail("No terms."); }
    if (terms.length > Verify.LIMITS.bilinearRank) { return Verify.fail("Too many terms for this checker."); }
    const failures = [];
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const out = new Array(n).fill(0);
        for (const t of terms) {
          if (t.a[i] && t.b[j]) {
            const f = (t.a[i] * t.b[j]) % q;
            for (let k = 0; k < n; k++) { out[k] = (out[k] + f * t.c[k]) % q; }
          }
        }
        const want = new Array(n).fill(0);
        const d = i + j;
        if (mode === "cyclic") { want[d % n] = 1; } else if (d < n) { want[d] = 1; }
        if (out.some((x, k) => x !== want[k])) { failures.push([i, j]); }
      }
    }
    const valid = failures.length === 0;
    const label = mode === "cyclic" ? `x^${n}-1` : `x^${n}`;
    const res = {
      ok: true, kind: "bilinear-rank", q, n, mode, rank: terms.length,
      basisPairsChecked: n * n, failingPairs: failures.slice(0, 5), failures: failures.length, valid,
      statement: valid ? `rank over GF(${q}) of multiplication mod ${label} (n=${n}) <= ${terms.length}` : null,
    };
    if (claimedRank !== null) {
      res.claim = `rank <= ${claimedRank}`;
      res.supportsClaim = valid && terms.length <= claimedRank;
    }
    return res;
  }
}
