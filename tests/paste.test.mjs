import assert from "node:assert/strict";
import test from "node:test";
import { AssistantMount } from "../site.js";
import { Desk } from "../js/desk.js";
import { Verify } from "../js/verify.js";

test("chat keeps distinct numeric rows visible across clipboard formats", () => {
  for (const eol of ["\n","\r\n","\r"]) {
    assert.equal(AssistantMount.pastedRows(["Check this","1 2 3","4 5 6"].join(eol)), "Check this 1 2 3; 4 5 6");
    assert.equal(AssistantMount.pastedRows("1 2 3;"+eol+"4 5 6"), "1 2 3; 4 5 6");
    assert.equal(AssistantMount.pastedRows("formula"+eol+"please"), "formula please");
  }
});

test("generalized row separators preserve the submitted digest and exact claim", async () => {
  const args={v:6,k:3,t:2,m:3,claimedBlocks:2,base:1};
  const text="1 2 3\n4 5 6";
  const blocks=AssistantMount.pastedRows(text);
  const a=await Desk.covering({...args,blocks});
  const b=await Desk.covering({...args,blocks:text});
  assert.equal(a.maximum,2);
  assert.equal(a.supportsClaim,true);
  assert.equal(a.witnessSha256,await Verify.sha256(blocks));
  assert.notEqual(a.witnessSha256,b.witnessSha256);
  assert.deepEqual({...a,witnessSha256:b.witnessSha256},b);
  assert.equal((await Desk.covering({...args,blocks:'1 2 3 4 5 6'})).ok,false);
  assert.equal((await Desk.covering({...args,blocks:Array(201).fill('1 2 3').join(';')})).ok,false);
});
test("chat preserves term boundaries in a bilinear scheme",async()=>{
  const scheme=AssistantMount.pastedRows("3 3 2\n1 1 3\n2 2 2");
  const r=await Desk.bilinear({q:2,n:2,mode:'truncated',claimedRank:3,scheme});
  assert.equal(r.witnessSha256,await Verify.sha256(scheme));
  assert.equal(r.valid,true);
  assert.equal(r.basisPairsChecked,4);
});
