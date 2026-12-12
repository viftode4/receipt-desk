import test from "node:test";
import assert from "node:assert/strict";
import { pastedBlocks, compareBlocks, rememberPaste, bindTurn, resetPaste, compareTurn } from "../js/pasted-blocks.js";
import { Desk } from "../js/desk.js";
import { AssistantMount } from "../site.js";

const input = "1 2 3\r\n4 5 6";
const rewrite = "1 2 4; 3 5 6";
test("same maximum and bound are insufficient evidence of the original rows", async () => {
  for (const blocks of [input, rewrite]) {
    const result = await Desk.covering({v:6,k:3,t:2,m:3,base:1,claimedBlocks:2,blocks});
    assert.equal(result.maximum,2);
    assert.equal(result.supportsClaim,true);
  }
  assert.deepEqual(compareBlocks(pastedBlocks(input),rewrite),
    {status:"changed",row:1,pasted:"1 2 3",received:"1 2 4"});
});

test("ignore separators but preserve order, repeated rows and label spelling", () => {
  const source = pastedBlocks("Please check C(6,3,2,3)\n"+input);
  for (const same of ["1 2 3; 4 5 6","1\t2 3\n4 5  6","1,2,3\r\n4,5,6"]) {
    assert.equal(compareBlocks(source,same).status,"matched");
  }
  for (const different of ["1 2 3","1 2 3;4 5 6;4 5 6","4 5 6;1 2 3","1 2 3 4 5 6","1 2 3;04 5 6","1 2 3;4 5 x"]) {
    assert.equal(compareBlocks(source,different).status,"changed");
  }
  assert.equal(AssistantMount.pastedRows("1 2 3\n\n4 5 6"),"1 2 3; 4 5 6");
  for (const text of ["my blocks: 1 2 3;4 5 6","1 2 3\nthen\n4 5 6","1 2 3\n4 5 x"]) {
    assert.equal(compareBlocks(pastedBlocks(text),"4 5 6").status,"ambiguous");
  }
});

test("a draft edit or mixed pastes cannot inherit confirmation, and new messages clear it", () => {
  rememberPaste(input,"A",true);
  bindTurn("B");
  assert.equal(compareTurn(input).status,"ambiguous");
  rememberPaste(input,"A",true);
  rememberPaste(rewrite,"AB",false);
  bindTurn("AB");
  assert.equal(compareTurn(input).status,"ambiguous");
  rememberPaste(input,"A",true);
  bindTurn("A");
  assert.equal(compareTurn(input).status,"matched");
  bindTurn("try something else");
  assert.equal(compareTurn(input).status,"unbound");
  rememberPaste(input,"A",true);
  resetPaste();
  bindTurn("A");
  assert.equal(compareTurn(input).status,"unbound");
});
