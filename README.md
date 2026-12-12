# Receipt Desk

Don't take an agent's word. Take its witness.

Receipt Desk is an open agentic website (Cognizant Open Agentic Web Challenge, MVP profile 0.3) that re-checks mathematical claims by exact computation in the visitor's browser, and exposes the same checks to other agents and agent sites.

- **Verifiers** (`js/verify.js`, no dependencies, no model): covering designs C(v,k,t); linear codes over GF(2)/GF(3) with exact minimum distance; bilinear-rank schemes for polynomial multiplication (mod x^n or x^n-1) over GF(2)/GF(3).
- **Ledger** (`data/records.json`, `data/witnesses/`): seven real improvements from the public SLIME frontier ledger, re-checkable in one click. Lower bounds proved on paper are listed but marked as not machine-checkable.
- **Receipt links** open the same verification in a fresh browser without a provider key. Try the [34-term T11 witness](https://viftode4.github.io/receipt-desk/#record-20). Its receipt links to the raw witness and gives its SHA-256.
- **Agent network**: `receipt_desk.hocon` / `receipt_desk.network.json`, one front agent, five tools (`get_site_state`, `verify_covering`, `verify_linear_code`, `verify_bilinear_rank`, `recheck_record`), all read-only. The assistant refuses to vouch for a claim without a witness.
- **Other agent sites** can load the network and call the reads through `bridge/` (shared with every origin; they return only public computation).
- The checked-in files form a static site. Run `python3 -m http.server` from this directory to serve it locally. The `runtime/` bundle comes from the [Open Agentic Web project](https://github.com/cognizant-ai-labs/agentic-web) and uses the Apache 2.0 license in `runtime/LICENSE.txt`.

Run `node --test "tests/*.test.mjs"` to check the verifiers, bundled witnesses, named receipt lookup, network, and bridge.

Made by SLIME. MIT license for the site code.
