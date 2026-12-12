// Standalone replay uses direct set intersections. No solver or network is needed.
function replay() {
  const $ = id => document.getElementById(id);
  const proof = JSON.parse($("proof").textContent);
  const {v,k,t,m,blocks,miss,witnessSha256} = proof;
  const require = (ok,reason) => {if(!ok) throw Error(reason)};
  function points(xs,n) {
    return Array.isArray(xs) && xs.length===n && new Set(xs).size===n &&
      xs.every(p=>Number.isInteger(p)&&p>=1&&p<=v);
  }
  async function check() {
    require([v,k,t,m].every(Number.isInteger)&&t>=1&&t<=k&&k<=30&&k<=v&&t<m&&m<=v&&v<=100,"Invalid parameters");
    require(typeof blocks==="string"&&blocks.length<=20000,"Invalid block text");
    const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(blocks));
    const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
    require(hash===witnessSha256,"Block text differs from the saved digest");
    const B=blocks.trim().split(/[;\n]/).map(line=>{
      const a=line.trim().split(/\s+/);
      require(a.every(x=>/^\d+$/.test(x))&&points(a.map(Number),k),"Invalid block");
      return a.map(Number);
    });
    require(B.length<=200&&points(miss,m),"Invalid number of rows or missed points");
    $("design").textContent="C("+[v,k,t,m].join(", ")+") · "+B.length+" blocks";
    $("set").textContent="{"+[...miss].sort((a,b)=>a-b).join(", ")+"}";
    $("hash").textContent=hash;
    const hits=B.map(b=>b.filter(x=>miss.includes(x)).length);
    const largest=Math.max(...hits);
    B.forEach((b,i)=>{
      const row=$("rows").insertRow();
      row.insertCell().textContent=i+1;
      const cell=row.insertCell();
      for(const p of b){
        const tag=document.createElement(miss.includes(p)?"mark":"span");
        tag.textContent=p;
        cell.append(tag," ");
      }
      row.insertCell().textContent=hits[i];
    });
    require(largest<t,"Row "+(hits.indexOf(largest)+1)+" covers this set with "+largest+" points");
    $("title").textContent="Missed set confirmed";
    $("result").textContent="These "+m+" points share at most "+largest+" points with any submitted row. Coverage requires at least "+t+" in a single row. A different block list could still work.";
  }
  check().catch(e=>{$("title").textContent="Proof rejected";$("result").textContent=e.message;});
}
export function saveMiss(a,r) {
  const data=JSON.stringify({v:a.v,k:a.k,t:a.t,m:a.m,blocks:a.blocks,miss:r.miss,witnessSha256:r.witnessSha256}).replaceAll("<","\\u003c");
  const file="<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<title>Check a missed set \u00b7 Receipt Desk</title>\n<style>\n*{box-sizing:border-box}body{max-width:750px;margin:4vh auto;padding:0 18px;font:16px/1.5 system-ui;color:#172f28;background:#f7f5ef}\nheader{font:bold 13px monospace;letter-spacing:1px;color:#0f5c4a}h1{font:normal clamp(31px,6vw,48px)/1.1 Georgia;margin:20px 0 12px}\n#design{font:15px monospace}#set{padding:14px;background:#dcece4;border-left:4px solid #0f5c4a;font:16px/1.6 monospace}\ntable{width:100%;border-collapse:collapse;font:15px/1.8 monospace;background:#fff}td,th{border-bottom:1px solid #ddd;padding:7px;text-align:left}\nth{background:#163c34;color:white}mark,span{display:inline-block;padding:0 3px}mark{background:#ffe0a2}footer,details{margin-top:20px;color:#425950;font-size:14px}code{overflow-wrap:anywhere}a{color:#0f5c4a}\n</style>\n<header>RECEIPT DESK \u00b7 OFFLINE CHECK</header><h1 id=\"title\">Checking the rows\u2026</h1>\n<p id=\"design\"></p><p id=\"set\"></p><p id=\"result\"></p>\n<p>Highlighted points belong to the proposed missed set.</p>\n<table><thead><tr><th>Row</th><th>Points in block</th><th>Hits</th></tr></thead><tbody id=\"rows\"></tbody></table>\n<details><summary>How to verify</summary><p>Count the highlighted points in each row. This page recomputes the intersections from the embedded blocks and compares the block text with the saved SHA-256 digest. The digest cannot establish authorship.</p><code id=\"hash\"></code></details>\n<footer>Submitted rows may differ from the <a href=\"https://github.com/arhancanli/quantavane-covering-records/tree/a7eaadbdd1f7dcc657f80d38f3c5b76683efadcd\">example by Arhan Canli, Quantavane</a> under <a href=\"https://creativecommons.org/licenses/by/4.0/\">CC BY 4.0</a>. <p>Made by SLIME</p></footer>\n<script id=\"proof\" type=\"application/json\">PROOF_DATA</script><script>REPLAY_CODE</script></html>\n".replace("PROOF_DATA",()=>data).replace("REPLAY_CODE",()=> "("+replay.toString()+")()");
  const link=document.createElement("a");
  link.download="missed-"+[a.v,a.k,a.t,a.m].join("-")+".html";
  link.href=URL.createObjectURL(new Blob([file],{type:"text/html"}));
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
