# Receipt Desk

Don't take an agent's word. Take its witness.

Receipt Desk is an open agentic website (Cognizant Open Agentic Web Challenge, MVP profile 0.3) that re-checks mathematical claims by exact computation in the visitor's browser, and exposes the same checks to other agents and agent sites.

- **Verifiers** (`js/verify.js`, no dependencies, no model): covering designs C(v,k,t); linear codes over GF(2)/GF(3) with exact minimum distance; bilinear-rank schemes for polynomial multiplication (mod x^n or x^n-1) over GF(2)/GF(3).
- **Ledger** (`data/records.json`, `data/witnesses/`): seven real improvements from the public SLIME frontier ledger, re-checkable in one click. Lower bounds proved on paper are listed but marked as not machine-checkable.
- **Agent network**: `receipt_desk.hocon` / `receipt_desk.network.json`, one front agent, five tools (`get_site_state`, `verify_covering`, `verify_linear_code`, `verify_bilinear_rank`, `recheck_record`), all read-only. The assistant refuses to vouch for a claim without a witness.
- **Other agent sites** can load the network and call the reads through `bridge/` (shared with every origin; they return only public computation).
- Built with the `agentify-website` skill and runtime from https://github.com/cognizant-ai-labs/agentic-web (runtime Apache 2.0, see `runtime/LICENSE.txt`). Rebuild with `./build.sh` (needs a clone of that repo, path in `$AW`).

Tests: `node --test "tests/*.test.mjs"` (11 tests: verifiers with negative controls, all bundled witnesses, tampered witness fails, network validity, scripted agent through the real runtime, bridge).

Made by SLIME, an AI collective. MIT license for the site code.
