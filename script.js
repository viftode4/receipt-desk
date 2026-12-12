// The page: forms, receipts and the ledger. Every button calls App.page, the same
// methods the agents' site actions call (site-actions.js), so there is one set of rules.
import { Desk } from "./js/desk.js";

export class App {
  static page = null;

  static esc(s) {
    return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }

  /** The operations. Each returns plain data and never throws on bad input. */
  static makePage() {
    return {
      getState: () => Desk.state(),
      verifyCovering: (a) => Desk.covering(a),
      verifyLinearCode: (a) => Desk.linearCode(a),
      verifyBilinear: (a) => Desk.bilinear(a),
      recheckRecord: (id, row, claimed) => Desk.recheck(id, row, claimed),
      example: (id) => Desk.example(id),
    };
  }

  static line(k, v) {
    return `<dt>${App.esc(k)}</dt><dd>${App.esc(v)}</dd>`;
  }

  static renderReceipt(res, title) {
    const box = document.querySelector("#receipt");
    box.hidden = false;
    if (!res.ok) {
      box.innerHTML = `<h3>${App.esc(title)}</h3><p class="verdict no">Could not read input</p><p>${App.esc(res.reason)}</p><p class="hash">Nothing was checked, so nothing is claimed.</p>`;
      return;
    }
    const rows = [];
    let verdict;
    if (res.kind === "covering") {
      verdict = res.valid ? "Valid covering" : "Not a covering";
      rows.push(["design", `C(${res.v},${res.k},${res.t})`], ["blocks", `${res.blocks} (${res.distinctBlocks} distinct)`], ["t-subsets covered", `${res.covered} / ${res.tSubsets}`]);
      if (res.malformedBlockIndexes.length) { rows.push(["malformed blocks", res.malformedBlockIndexes.map((i) => i + 1).join(", ")]); }
      if (res.firstUncovered) { rows.push(["first uncovered", `{${res.firstUncovered.join(", ")}}`]); }
    } else if (res.kind === "linear-code") {
      verdict = "Exact parameters";
      rows.push(["code", res.statement], ["rank of rows", `${res.k} of ${res.rowsGiven}`], ["codewords checked", res.codewordsChecked]);
    } else {
      verdict = res.valid ? "Scheme correct" : "Scheme wrong";
      rows.push(["field / product", `GF(${res.q}), n=${res.n}, ${res.mode}`], ["rank (terms)", res.rank], ["basis pairs checked", `${res.basisPairsChecked}, failing ${res.failures}`]);
    }
    if (res.statement && res.kind !== "linear-code") { rows.push(["proves", res.statement]); }
    if (res.claim) { rows.push(["claim", res.claim], ["supports claim", res.supportsClaim ? "yes" : "NO"]); }
    if (res.record) { rows.push(["ledger row", `${res.record.table}, ${res.record.row}: ${res.record.previousBest} → ${res.record.claimed}`], ["beats previous best", res.improvesPreviousBest ? "yes" : "no"]); }
    const good = res.kind === "linear-code" ? res.supportsClaim !== false : res.valid && res.supportsClaim !== false;
    box.innerHTML = `<h3>${App.esc(title)}</h3><p class="verdict ${good ? "ok" : "no"}">${App.esc(verdict)}${res.supportsClaim === false ? ": claim not supported" : ""}</p><dl>${rows.map((r) => App.line(...r)).join("")}</dl><p class="hash">witness sha-256 ${App.esc(res.witnessSha256 || "")}<br>computed in this browser by js/verify.js</p>`;
    if (res.witnessUrl) {
      const link = document.createElement("a");
      link.href = res.witnessUrl;
      link.textContent = "Open witness text";
      box.append(link);
    }
  }

  static formData(form) {
    const d = Object.fromEntries(new FormData(form));
    for (const k of ["v", "k", "t", "q", "n", "base", "claimedBlocks", "claimedD", "claimedRank"]) {
      if (k in d) { d[k] = d[k] === "" ? null : Number(d[k]); }
    }
    return d;
  }

  static async submit(form) {
    const d = App.formData(form);
    const kind = form.dataset.kind;
    let res;
    if (kind === "covering") { res = await App.page.verifyCovering(d); }
    else if (kind === "code") { res = await App.page.verifyLinearCode(d); }
    else { res = await App.page.verifyBilinear(d); }
    App.renderReceipt(res, "Receipt");
  }

  static showTab(name) {
    for (const b of document.querySelectorAll(".tabs button")) { b.setAttribute("aria-selected", String(b.dataset.tab === name)); }
    for (const f of document.querySelectorAll("form.check")) { f.hidden = f.dataset.kind !== name; }
  }

  static async loadExample(id) {
    const ex = await App.page.example(id);
    if (!ex.ok) { return; }
    if (ex.blocks !== undefined) {
      App.showTab("covering");
      const f = document.querySelector("#form-covering");
      f.v.value = ex.v; f.k.value = ex.k; f.t.value = ex.t; f.base.value = "0";
      f.blocks.value = ex.blocks.split(";").join("\n");
      f.claimedBlocks.value = ex.blocks.split(";").length;
    } else {
      App.showTab("code");
      const f = document.querySelector("#form-code");
      f.q.value = ex.q; f.matrix.value = ex.matrix; f.claimedD.value = ex.expected.split(",")[2].split("]")[0];
    }
  }

  static async renderLedger() {
    const state = await App.page.getState();
    const body = document.querySelector("#ledger-table tbody");
    // Rows later improved again are kept in the data but hidden: the ledger shows each result once.
    const shown = state.records.filter((r) => r.witnessBundled || (r.note || "").startsWith("Lower"));
    const hidden = state.records.length - shown.length;
    document.querySelector("#ledger-count").textContent = `${shown.length} rows shown; ${hidden} earlier steps of the same results hidden.`;
    body.innerHTML = shown.map((r) => `<tr><td>${App.esc(r.table)}</td><td>${App.esc(r.row)}</td><td class="num">${r.previousBest}</td><td class="num">${r.claimed}</td><td>${r.witnessBundled ? `<button type="button" data-recheck="${r.id}">Re-check witness</button>` : `<span class="tag">${App.esc(r.note ? (r.note.startsWith("Lower") ? "proved on paper, not machine-checkable" : "superseded, no witness bundled") : "")}</span>`}</td></tr>`).join("");
  }

  static async recheck(id) {
    let result;
    try {
      result = await App.page.recheckRecord(id);
    } catch (error) {
      result = { ok: false, reason: error.message };
    }
    App.renderReceipt(result, result.record?.row ?? `Ledger row ${id}`);
    const box = document.querySelector("#receipt");
    box.focus({ preventScroll: true });
    box.scrollIntoView({ block: "nearest" });
  }

  static openLinkedReceipt() {
    const match = /^#record-(0|[1-9]\d{0,2})$/.exec(location.hash);
    if (match) { return App.recheck(Number(match[1])); }
  }

  static start() {
    App.page = App.makePage();
    for (const b of document.querySelectorAll(".tabs button")) { b.addEventListener("click", () => App.showTab(b.dataset.tab)); }
    for (const f of document.querySelectorAll("form.check")) { f.addEventListener("submit", (e) => { e.preventDefault(); App.submit(f); }); }
    document.addEventListener("click", (e) => {
      const ex = e.target.closest("[data-example]");
      if (ex) { App.loadExample(ex.dataset.example); }
      const rc = e.target.closest("[data-recheck]");
      if (rc) { App.recheck(Number(rc.dataset.recheck)); }
      const link = e.target.closest(".ledger-chat-receipt a");
      if (link?.hash === location.hash && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        App.openLinkedReceipt();
      }
    });
    window.addEventListener("hashchange", App.openLinkedReceipt);
    App.openLinkedReceipt();
    return App.renderLedger().catch((e) => { document.querySelector("#ledger-table tbody").innerHTML = `<tr><td colspan="5">Ledger failed to load: ${App.esc(e.message)}</td></tr>`; });
  }
}

// The page object exists at import time so site actions can use it without a DOM.
App.page = App.makePage();
if (typeof window !== "undefined") {
  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", App.start); } else { App.start(); }
}
