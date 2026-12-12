import test from "node:test";
import assert from "node:assert/strict";
import { parseQuestion, checkQuestion, bindQuestion } from "../js/covering-question.js";
import { Desk } from "../js/desk.js";

const args = {v:6,k:3,t:2,m:3,claimedBlocks:2,base:1,blocks:"1 2 3; 4 5 6"};
const q = "C(6,3,2,3) ≤ 2";
test("bind explicit tuples, named parameters and integer bounds", () => {
  for (const text of [q, "Check c (6, 3, 2, 3) <= 2?", "C(6,3,2,3) \\leq 2",
    "v=6 k=3 t=2 m=3 claimedBlocks=2", "C(6,3,2,3) with at most 2 blocks"]) {
    const expected = parseQuestion(text);
    assert.deepEqual(expected,{v:6,k:3,t:2,m:3,claimedBlocks:2});
    assert.equal(checkQuestion(args, expected).fields.length,5);
    for (const field of Object.keys(expected)) {
      for (const value of [undefined, expected[field]+1]) {
        assert.match(checkQuestion({...args,[field]:value}, expected).error,/Check stopped/);
      }
    }
  }
  for (const base of ["base=1","base 1","1-based"]) {
    assert.ok(checkQuestion({...args,base:0},parseQuestion(q+" "+base)).error);
  }
  assert.ok(checkQuestion(args,parseQuestion("C(6,3,2)")).error);
  assert.deepEqual(parseQuestion("Check these two blocks"),{});
});

test("do not reinterpret conflicting questions, malformed bounds or a lower bound", () => {
  for (const text of [q+" or C(6,3,2,4)",q+" at most 1 block",q+" m=4","C(6,3,2) ≥ 2",
      q+".5",q+" + 1",q+"/3",q+"e5","C(6,3,2,3) ≤ n","C(6,3,2,3,4)"]) {
    assert.ok(parseQuestion(text).error,text);
  }
  bindQuestion("C(6,3,2,3) ≤ 1");
  assert.ok(checkQuestion(args).error);
  bindQuestion("");
  assert.deepEqual(checkQuestion(args),{fields:[]});
});

test("same witness digest, valid covering, opposite bound verdict",async()=>{
  const a=await Desk.covering({...args,claimedBlocks:1}), b=await Desk.covering(args);
  assert.equal(a.witnessSha256,b.witnessSha256);
  assert.deepEqual([a.valid,b.valid,a.supportsClaim,b.supportsClaim],[true,true,false,true]);
  assert.ok(checkQuestion(args,parseQuestion("C(6,3,2,3) ≤ 1")).error);
});

test("same witness digest, missed triple, every four-set covered",async()=>{
  const triple={...args,blocks:"1 2 3; 1 4 5"}, four={...triple,m:4};
  const a=await Desk.covering(triple), b=await Desk.covering(four);
  assert.equal(a.witnessSha256,b.witnessSha256);
  assert.deepEqual(a.miss,[2,4,6]);
  assert.deepEqual([a.valid,b.valid,a.supportsClaim,b.supportsClaim],[false,true,false,true]);
  assert.ok(checkQuestion(four,parseQuestion(q)).error);
});
