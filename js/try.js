import { Desk } from "./desk.js";

const rows = [[1,2,3], [1,4,5]];
const blocks = rows.map(row => row.join(" ")).join("\n");
const button = m => document.getElementById(m === 3 ? "try-three" : "try-four");
const result = document.getElementById("trial-result");
const count = document.getElementById("trial-count");
const example = document.getElementById("trial-example");
let revision = 0;

// Count all subsets independently and check against the same solver chat uses.
async function show(m) {
  const turn = ++revision;
  for (const n of [3,4]) button(n).setAttribute("aria-pressed", String(n === m));
  let total = 0;
  const missed = [];
  for (let mask = 0; mask < 64; mask++) {
    const group = [1,2,3,4,5,6].filter(n => mask & (1 << (n-1)));
    if (group.length !== m) continue;
    total++;
    if (rows.every(row => row.filter(n => group.includes(n)).length < 2)) missed.push(group);
  }

  count.textContent = "Checking…";
  example.textContent = "";
  result.dataset.miss = "false";
  for (const n of document.querySelectorAll(".samples b")) n.classList.remove("shared");
  try {
    const receipt = await Desk.covering({v:6,k:3,t:2,m,base:1,claimedBlocks:2,blocks});
    if (turn !== revision) return;
    if (!receipt.ok || receipt.supportsClaim !== (missed.length === 0) ||
        (missed.length && !missed.some(g => g.join() === receipt.miss.join()))) {
      throw new Error("Missing or inconsistent receipt");
    }
    count.textContent = `${total - missed.length} of ${total} groups covered`;
    result.dataset.miss = String(!receipt.valid);
    if (receipt.valid) {
      example.textContent = "Every group of four passes. What happens with three?";
    } else {
      example.textContent = `{${receipt.miss.join(", ")}} shares only one number with each row.`;
      for (const n of document.querySelectorAll(".samples b")) {
        n.classList.toggle("shared", receipt.miss.includes(Number(n.textContent)));
      }
    }
  } catch {
    if (turn === revision) count.textContent = "Check unavailable. Try the offline version.";
  }
}
for (const n of [3,4]) button(n).addEventListener("click", () => show(n));
show(4);
