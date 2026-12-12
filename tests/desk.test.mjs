// Tests for Receipt Desk: verifiers (with negative controls), bundled records, the
// network, and a scripted agent calling the desk's tools through the real runtime.
// Run: node --test "tests/*.test.mjs"
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ActionRegistry } from "../runtime/actions.js";
import { AgentNetwork, validateNetwork } from "../runtime/kernel.js";
import { buildToolTable, dispatchToolCall, runAgent } from "../runtime/runner.js";
import { TraceBus } from "../runtime/trace.js";
import { StubDocument } from "./stub_document.mjs";
import { ScriptedModel } from "./scripted_model.mjs";

const BASE = "http://localhost:8080";
const NETWORK = "receipt_desk";
const ROOT = new URL("../", import.meta.url);

// The desk loads its data with fetch: serve it from disk.
globalThis.fetch = async (url) => {
  try {
    const body = await readFile(new URL(url));
    return { ok: true, status: 200, text: async () => body.toString("utf8"), json: async () => JSON.parse(body.toString("utf8")) };
  } catch {
    return { ok: false, status: 404 };
  }
};
globalThis.document = StubDocument.fromHtml(await readFile(new URL("../index.html", import.meta.url), "utf8"), `${BASE}/`);
const { Verify } = await import("../js/verify.js");
const { Desk } = await import("../js/desk.js");
const { registerActions } = await import("../site-actions.js");
const bridge = await import("../bridge/bridge-actions.js");

const FANO = "0 1 2;0 3 4;0 5 6;1 3 5;1 4 6;2 3 6;2 4 5";

async function registry(mod = { registerActions }) {
  const reg = new ActionRegistry();
  await mod.registerActions({ register: reg.register.bind(reg, { base: BASE, network: NETWORK }) });
  return reg;
}

test("covering: Fano plane is a valid C(7,3,2) with 7 blocks, and supports the claim", () => {
  const r = Verify.covering({ v: 7, k: 3, t: 2, blocks: Verify.parseBlocks(FANO), claimedBlocks: 7 });
  assert.equal(r.valid, true);
  assert.equal(r.covered, 21);
  assert.equal(r.supportsClaim, true);
});

test("covering negative controls: missing block, malformed block, point out of range, wrong claim", () => {
  const six = FANO.split(";").slice(0, 6).join(";");
  const r = Verify.covering({ v: 7, k: 3, t: 2, blocks: Verify.parseBlocks(six) });
  assert.equal(r.valid, false);
  assert.deepEqual(r.firstUncovered, [2, 4]);
  assert.equal(Verify.covering({ v: 7, k: 3, t: 2, blocks: Verify.parseBlocks(FANO + ";0 0 1") }).valid, false);
  assert.equal(Verify.covering({ v: 7, k: 3, t: 2, blocks: Verify.parseBlocks(FANO + ";0 1 9") }).valid, false);
  assert.equal(Verify.covering({ v: 7, k: 3, t: 2, blocks: Verify.parseBlocks(FANO), claimedBlocks: 6 }).supportsClaim, false);
  assert.equal(Verify.covering({ v: 7, k: 3, t: 2, blocks: [] }).ok, false);
});

test("covering: t=3 and one-based labels", () => {
  // all 4-subsets of {1..5} cover every triple of 5 points
  const blocks = Verify.parseBlocks("1 2 3 4;1 2 3 5;1 2 4 5;1 3 4 5;2 3 4 5");
  assert.equal(Verify.covering({ v: 5, k: 4, t: 3, blocks, base: 1 }).valid, true);
  assert.equal(Verify.covering({ v: 5, k: 4, t: 3, blocks: blocks.slice(0, 3), base: 1 }).valid, false);
});

test("linear codes: Hamming, binary Golay [23,12,7], ternary Golay [11,6,5], dependent rows", async () => {
  const ex = await Desk.json("data/examples.json");
  for (const id of ["hamming", "golay23", "golay11"]) {
    const r = Verify.linearCode({ q: ex[id].q, matrix: Verify.parseMatrix(ex[id].matrix) });
    assert.equal(r.statement, ex[id].expected);
  }
  assert.equal(Verify.linearCode({ q: 2, matrix: Verify.parseMatrix("1000110\n0100101\n0010011\n0001111"), claimedD: 4 }).supportsClaim, false);
  const dep = Verify.linearCode({ q: 2, matrix: Verify.parseMatrix("110\n110") });
  assert.equal(dep.k, 1);
  assert.equal(dep.generatorRowsIndependent, false);
  assert.equal(Verify.linearCode({ q: 5, matrix: [[1]] }).ok, false);
  assert.equal(Verify.linearCode({ q: 2, matrix: [[1, 2]] }).ok, false);
});

test("bilinear: tiny GF(2) scheme passes, tampered scheme fails", () => {
  const good = "3 3 2\n1 1 3\n2 2 2";
  const r = Verify.bilinear({ q: 2, n: 2, mode: "truncated", text: good, claimedRank: 3 });
  assert.equal(r.valid, true);
  assert.equal(r.rank, 3);
  assert.equal(Verify.bilinear({ q: 2, n: 2, mode: "truncated", text: "3 3 2\n1 1 3\n2 2 3" }).valid, false);
  assert.equal(Verify.bilinear({ q: 2, n: 2, mode: "truncated", text: good, claimedRank: 2 }).supportsClaim, false);
  assert.equal(Verify.bilinear({ q: 2, n: 2, mode: "truncated", text: "zz 1 1" }).ok, false);
});

test("every bundled ledger witness verifies and beats its previous best; a tampered copy fails", async () => {
  const state = await Desk.state();
  const withWitness = state.records.filter((r) => r.witnessBundled);
  assert.equal(withWitness.length, 7);
  for (const r of withWitness) {
    const res = await Desk.recheck(r.id);
    assert.equal(res.valid, true, `${r.row} ${r.claimed}`);
    assert.equal(res.rank, r.claimed);
    assert.equal(res.improvesPreviousBest, true);
  }
  const rec = (await Desk.json("data/records.json")).find((x) => x.witness);
  const text = (await Desk.text(rec.witness.file)).split("\n");
  text[0] = text[0].replace(/\S+$/, (c) => (c === "1" ? "2" : "1"));
  assert.equal(Verify.bilinear({ q: rec.witness.q, n: rec.witness.n, mode: rec.witness.mode, text: text.join("\n") }).valid, false);
  const none = await Desk.recheck(9);
  assert.equal(none.ok, false);
  assert.match(none.reason, /Lower bound/);
});

test("network is valid, one front agent, grounded, and the manifest lists the five tools", async () => {
  const config = JSON.parse(await readFile(new URL("../receipt_desk.network.json", import.meta.url), "utf8"));
  const manifest = JSON.parse(await readFile(new URL("../agent-manifest.json", import.meta.url), "utf8"));
  const network = new AgentNetwork(config, NETWORK);
  assert.deepEqual(validateNetwork(network).errors, []);
  assert.equal(network.findFrontMan(), "receipt_desk_assistant");
  assert.equal(manifest.peer_policy.mode, "closed");
  assert.deepEqual(manifest.actions.agentTools, ["get_site_state", "verify_covering", "verify_linear_code", "verify_bilinear_rank", "recheck_record"]);
  const text = network.getAgentSpec("receipt_desk_assistant").instructions;
  assert.ok(text.includes("not a claim") || text.includes("A claim is not evidence"));
  assert.ok(text.includes("Never invent prices"));
});

test("a named ledger result matches the ID replay, and ambiguous requests need a claimed value", async () => {
  const { model } = await agentRun([
    { tool: "website_recheck_record", arguments: { row: "T11 truncated", claimed: 34 } },
    { text: "Re-checked 121 basis pairs." },
  ], "Check the rank-34 T11 result.");
  const receipt = model.toolResults(1)[0].result;
  assert.deepEqual(receipt, await Desk.recheck(20));
  assert.equal(receipt.basisPairsChecked, 121);
  assert.equal(receipt.failures, 0);
  assert.equal(receipt.receiptUrl, new URL("#record-20", ROOT).href);
  assert.equal(receipt.witnessUrl, new URL("data/witnesses/t11_rank34.txt", ROOT).href);
  assert.match((await Desk.recheck(undefined, "T11 truncated")).reason, /35, 34/);
  assert.equal((await Desk.recheck(undefined, "T11 truncated", 33)).ok, false);
  assert.equal((await Desk.recheck(20, "T10 truncated")).ok, false);
});

async function agentRun(steps, prompt) {
  const config = JSON.parse(await readFile(new URL("../receipt_desk.network.json", import.meta.url), "utf8"));
  const manifest = JSON.parse(await readFile(new URL("../agent-manifest.json", import.meta.url), "utf8"));
  const network = new AgentNetwork(config, NETWORK);
  const model = new ScriptedModel(steps);
  const ctx = {
    network, manifest, actions: await registry(), baseOrigin: BASE, displayOrigin: "localhost:8080",
    trace: new TraceBus(), isTop: true, frontMan: network.findFrontMan(), history: [], llm: model,
    confirmWebsiteActions: async () => true,
  };
  const result = await runAgent(ctx, ctx.frontMan, prompt, null, []);
  return { model, result };
}

test("a scripted agent verifies a covering through the real runtime and sees the exact receipt", async () => {
  const { model, result } = await agentRun([
    { tool: "website_verify_covering", arguments: { v: 7, k: 3, t: 2, blocks: FANO, claimedBlocks: 7 } },
    { text: "Valid: 21 of 21 pairs covered by 7 blocks." },
  ], "Is this a C(7,3,2) covering?");
  const names = model.toolNames(0);
  for (const n of ["verify_covering", "verify_linear_code", "verify_bilinear_rank", "recheck_record", "get_site_state"]) {
    assert.ok(names.includes(`website_${n}`), n);
  }
  const receipt = model.toolResults(1)[0];
  assert.equal(receipt.status, "succeeded");
  assert.equal(receipt.result.valid, true);
  assert.equal(receipt.result.supportsClaim, true);
  assert.match(result.text, /Valid/);
  const sent = model.calls[0].messages[0].content.length + JSON.stringify(model.calls[0].tools).length;
  assert.ok(sent < 16000, `model call sends ${sent} chars`);
});

test("a bad covering is reported as invalid, not as an error, and a bad input says nothing was checked", async () => {
  const { model } = await agentRun([
    { tool: "website_verify_covering", arguments: { v: 7, k: 3, t: 2, blocks: "0 1 2;0 3 4" } },
    { text: "Not valid." },
  ], "check");
  const r = model.toolResults(1)[0].result;
  assert.equal(r.valid, false);
  assert.ok(r.uncovered > 0);
  const { model: m2 } = await agentRun([
    { tool: "website_verify_bilinear_rank", arguments: { q: 2, n: 2, mode: "truncated", scheme: "not a scheme" } },
    { text: "Could not read." },
  ], "check");
  assert.equal(m2.toolResults(1)[0].result.ok, false);
});

test("schema rejects out-of-range arguments before any check runs", async () => {
  const { model } = await agentRun([
    { tool: "website_recheck_record", arguments: { id: -1 } },
    { text: "Rejected." },
  ], "recheck");
  const msg = JSON.stringify(model.calls[1].messages.filter((m) => m.role === "tool"));
  assert.match(msg, /rror|minimum|invalid/i);
});

test("the bridge shares the same five reads with every origin and nothing that writes", async () => {
  const reg = new ActionRegistry();
  const seen = [];
  await bridge.registerActions({ register: (def) => { seen.push(def); reg.register({ base: BASE, network: NETWORK }, def); } });
  assert.deepEqual(seen.map((d) => d.name).sort(), ["get_site_state", "recheck_record", "verify_bilinear_rank", "verify_covering", "verify_linear_code"]);
  for (const d of seen) {
    assert.equal(d.effect, "read");
    assert.deepEqual(d.callerOrigins, ["*"]);
  }
  const rc = seen.find((d) => d.name === "recheck_record");
  assert.equal((await rc.execute({ id: 0 })).valid, true);
});

test("ordinary forms keep accepting a nine-point subset", async () => {
  const receipt = await Desk.covering({v:9,k:9,t:9,blocks:"0 1 2 3 4 5 6 7 8"});
  assert.equal(receipt.valid,true);
  assert.equal(receipt.covered,1);
});

test("generalized covering separates the bound, coverage and a missed set", async () => {
  const input = {v:6,k:3,t:2,m:3,base:1,blocks:"1 2 3\n4 5 6",claimedBlocks:1};
  const full = await Desk.covering(input);
  assert.equal(full.maximum,2);
  assert.equal(full.valid,true);
  assert.equal(full.supportsClaim,false);
  const cut = await Desk.covering({...input,blocks:"1 2 3"});
  assert.equal(cut.valid,false);
  assert.equal(new Set(cut.miss).size,3);
  assert.ok(cut.miss.filter(p=>p<=3).length<2);
  assert.equal((await Desk.covering({...input,m:2})).ok,false);
  assert.equal((await Desk.covering({...input,blocks:"1 1 2"})).ok,false);
});
