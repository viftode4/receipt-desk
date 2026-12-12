// A set misses every block when its occupancy in each block is below t.
// Disjoint incidence components have independent constraints, so maxima add.
export function prove({v,k,t,m,text},budget=30000000) {
  const B=text.trim().split(/\n/).map((line,i)=>{
    const parts=line.trim().split(/\s+/), a=parts.map(Number)
    if(parts.some(s=>!/^\d+$/.test(s))||a.length!==k||new Set(a).size!==k||a.some(p=>p<1||p>v))
      throw Error('Row '+(i+1)+' needs '+k+' distinct integers from 1 to '+v+'.')
    return a
  })
  const at=Array.from({length:v+1},()=>[])
  B.forEach((b,i)=>b.forEach(p=>at[p].push(i)))
  const unseen=new Set(Array.from({length:v},(_,i)=>i+1)), components=[]
  let nodes=0
  while(unseen.size){
    const points=[unseen.values().next().value], rows=new Set()
    unseen.delete(points[0])
    for(const p of points)for(const i of at[p])if(!rows.has(i)){
      rows.add(i)
      for(const q of B[i])if(unseen.delete(q))points.push(q)
    }
    // If t=k, the complement of a missed set must hit every block.
    // Branch on the first selected point of an unhit block, forbidding earlier choices.
    if(t===k && points.length<=30 && rows.size){
      const masks=[...rows].map(i=>B[i].reduce((s,p)=>s|(1<<points.indexOf(p)),0))
      const full=(1<<points.length)-1
      let min=points.length,hit=full
      function cover(used,banned,n){
        if(++nodes>budget)throw Error('Search limit reached. No verdict.')
        if(n>=min)return
        let candidates=0,packed=0,lower=0,smallest=k+1
        for(const row of masks){
          if(row&used)continue
          const a=row&~banned
          if(!a)return
          if(!(a&packed)){
            packed|=a
            if(n+(++lower)>=min)return
          }
          let count=0
          for(let x=a;x&&count<smallest;x&=x-1)count++
          if(count<smallest){smallest=count;candidates=a}
        }
        if(!candidates){min=n;hit=used;return}
        while(candidates){
          const bit=candidates&-candidates
          cover(used|bit,banned,n+1)
          banned|=bit
          candidates^=bit
        }
      }
      const start=nodes
      cover(0,0,0)
      const example=points.filter((_,i)=>!(hit&(1<<i)))
      components.push({points:points.sort((a,b)=>a-b),maximum:example.length,example,nodes:nodes-start})
      continue
    }
    const types=new Map()
    for(const p of points){
      const key=at[p].join(',')
      if(!types.has(key))types.set(key,{ids:at[p],labels:[]})
      types.get(key).labels.push(p)
    }
    const A=[...types.values()].sort((a,b)=>b.ids.length-a.ids.length)
    const cap=B.map(()=>t-1), chosen=[]
    let best=[]
    function room(a){
      let r=a.labels.length
      for(const i of a.ids)if(cap[i]<r)r=cap[i]
      return r
    }
    function visit(j){
      if(++nodes>budget)throw Error('Search limit reached. No verdict.')
      if(chosen.length>best.length)best=chosen.slice()
      let bound=chosen.length
      for(let i=j;i<A.length;i++)bound+=room(A[i])
      if(bound<=best.length)return
      const a=A[j],n=room(a)
      for(const i of a.ids)cap[i]-=n
      chosen.push(...a.labels.slice(0,n))
      for(let x=n;x>=0;x--){
        visit(j+1)
        if(x){chosen.pop();for(const i of a.ids)cap[i]++}
      }
    }
    const start=nodes
    visit(0)
    components.push({points:points.sort((a,b)=>a-b),maximum:best.length,example:best,nodes:nodes-start})
  }
  const witness=components.flatMap(c=>c.example)
  return {blocks:B.length,maximum:witness.length,valid:witness.length<m,miss:witness.length<m?null:witness.slice(0,m),components,nodes}
}
