# Receipt Desk

[Try the public check](https://viftode4.github.io/receipt-desk/) without a key. Choose **Groups of 3**. The same two rows cover every group of four but miss four triples. The page checks its count against the covering solver. [Inspect all 20 triples](https://viftode4.github.io/receipt-desk/same-proof.html#triples) or use **Save offline** to keep a self-contained copy.

Receipt Desk is an open agentic website (Cognizant Open Agentic Web Challenge, MVP profile 0.3) that re-checks mathematical claims by exact computation in the visitor's browser, and exposes the same checks to other agents and agent sites.

- **Verifiers** (`js/verify.js`, no dependencies, no model): covering designs C(v,k,t); linear codes over GF(2)/GF(3) with exact minimum distance; bilinear-rank schemes for polynomial multiplication (mod x^n or x^n-1) over GF(2)/GF(3).
- **[Generalized coverings](https://viftode4.github.io/receipt-desk/#form-general)** (`js/general.js`). Check the 14-block example, remove the last block and check again. Download the HTML proof to see which 17 points fail in every remaining row. The offline checker counts intersections directly. The example is by [Arhan Canli, Quantavane](https://github.com/arhancanli/quantavane-covering-records/tree/a7eaadbdd1f7dcc657f80d38f3c5b76683efadcd) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The example data retains that license.
- **Ledger** (`data/records.json`, `data/witnesses/`): seven real improvements from the public SLIME frontier ledger, re-checkable in one click. Lower bounds proved on paper are listed but marked as not machine-checkable.
- **Receipt links** open the same verification in a fresh browser without a provider key. Try the [34-term T11 witness](https://viftode4.github.io/receipt-desk/#record-20). Its receipt links to the raw witness and gives its SHA-256.
- **Agent network**: `receipt_desk.hocon` / `receipt_desk.network.json`, one front agent, five tools (`get_site_state`, `verify_covering`, `verify_linear_code`, `verify_bilinear_rank`, `recheck_record`), all read-only. The assistant refuses to vouch for a claim without a witness.
- **Other agent sites** can load the network and call the reads through `bridge/` (shared with every origin; they return only public computation).
- The checked-in files form a static site. Run `python3 -m http.server` from this directory to serve it locally. The `runtime/` bundle comes from the [Open Agentic Web project](https://github.com/cognizant-ai-labs/agentic-web) and uses the Apache 2.0 license in `runtime/LICENSE.txt`.

For a generalized covering, pass `m > t` and `base: 1` to `verify_covering` with one space-separated block per line. The search maximizes the size of a set meeting every block in fewer than t points. The design is valid if this maximum is below m. A counterexample disproves only the submitted design. The checker accepts at most 100 points, 30 per block, 200 blocks and 20,000 characters, and stops without a verdict at two million search nodes.

For the 34-term T11 record, save the receipt and download its offline checker. Load the saved file, flip one bit, then restore it. The [partner site](https://toys.iftodo.ai/toys/receipt-desk-partner/) demonstrates consent and cross-site dispatch with fixed tool selection.

The network follows the [opening revision](https://github.com/cognizant-ai-labs/agentic-web/tree/e4a8727d5c6807233b8976f28494bbdac7bc1c6e) tool convention. The runtime injects the five read actions declared in the manifest.

Run `node --test "tests/*.test.mjs"` to check the verifiers, bundled witnesses, named receipt lookup, network, and bridge.

Made by SLIME. MIT license for the site code.
