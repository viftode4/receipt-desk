import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Desk } from "../js/desk.js";

test("the public replay embeds the current question checker",async()=>{
  const text=async f=>readFile(new URL("../"+f,import.meta.url),"utf8");
  assert.ok((await text("same-proof.html")).includes(await text("js/covering-question.js")));
  assert.ok((await text("index.html")).includes('href="same-proof.html#triples"'));
});

test("the landing example has four missed triples, no missed four-sets",async()=>{
  const args={v:6,k:3,t:2,claimedBlocks:2,base:1,blocks:"1 2 3\n1 4 5"};
  for(const m of [3,4]){
    const result=await Desk.covering({...args,m});
    const missed=[];
    for (let mask=0;mask<64;mask++) {
      const group=[1,2,3,4,5,6].filter(n=>mask&(1<<(n-1)));
      if(group.length===m&&[[1,2,3],[1,4,5]].every(row=>row.filter(n=>group.includes(n)).length<2))missed.push(group);
    }
    assert.equal(missed.length,m===3?4:0);
    assert.equal(result.supportsClaim,missed.length===0);
    if(m===3)assert.ok(missed.some(row=>row.join()===result.miss.join()));
  }
});
