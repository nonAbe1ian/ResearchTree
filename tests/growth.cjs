"use strict";
// Pure JS. No browser, fixtures from outside the repository or image files.
const assert=require("node:assert/strict");
const {execFileSync}=require("node:child_process");
const path=require("node:path");
const base=path.resolve(__dirname,"..");
global.Growth=require("../research-tree/assets/growth.js");
const Landscape=require("../research-tree/assets/landscape.js");
const Routes=require("../research-tree/assets/routes.js");
const read=dir=>JSON.parse(execFileSync("python3",[
  "-B",path.join(base,"research-tree/scripts/tree.py"),"--project",path.join(base,dir),"status","--json"
]));
const changed=(a,b)=>a.data.reduce((sum,pixel,i)=>sum+(pixel!==b.data[i]),0);
const {min,max,abs}=Math;
function make(n,mode,seed=1){
  const next=Growth.rng(seed),nodes={};
  let trunk;
  for(let i=0;i<n;i++){
    const branch=!!i&&(mode==="fan"||mode==="arm"||mode==="mix"&&next()<.77);
    const parents=i?[branch?"N"+(mode==="fan"?0:mode==="arm"?i-1:Math.floor(next()*i)):trunk]:[];
    if(i>=3&&mode==="mix"&&next()<.33)parents.push("N"+Math.floor(next()*i));
    const id="N"+i;
    nodes[id]={id,parents:[...new Set(parents)],branch,title:"Question "+i+" tests",question:"Under what conditions does it hold?"};
    if(!branch)trunk=id;
  }
  return nodes;
}
function inspectTree(g,nodes){
  const {all,width,height,goal}=g;
  assert.equal(all.length,Object.keys(nodes).length);
  assert.equal(g.trunk.length,all.filter(t=>!t.n.branch).length);
  assert.equal(g.grafts.length+all.length-1,all.reduce((s,t)=>s+t.n.parents.length,0));
  assert.equal(new Set(all.map(t=>[t.x,t.y].join(","))).size,all.length);
  for(const t of all){
    assert(t.y<goal.y&&abs(t.x)<width/2&&abs(t.y)<height/2,t.n.id+" bounds");
    const p=t.parent||goal;
    assert.deepEqual(t.path[0],{x:p.x,y:p.y});
    assert.deepEqual(t.path.at(-1),{x:t.x,y:t.y});
    assert.deepEqual(new Set([t.parent,...t.grafts].filter(Boolean).map(a=>a.n.id)),new Set(t.n.parents));
    for(const q of t.path)assert(Number.isFinite(q.x)&&Number.isFinite(q.y));
  }
}
function inspectEdges(g){
  let edges=0;
  const roots=g.trunk;
  assert(g.cw>=216&&g.ch>=108);
  assert.equal(g.edges.length,g.mainOnly?roots.length-1:g.all.reduce((sum,t)=>sum+t.n.parents.length,0));
  for(let i=0;i<roots.length;i++){
    assert.equal(roots[i].x,roots[0].x,"main questions must share one x coordinate");
    if(i)assert(roots[i].y>roots[i-1].y,"trunk doubled back");
  }
  for(const t of g.all){
    assert(Routes.brief(t.n).trim().length);
    if(!g.column&&t.n.branch){
      assert.equal(t.x>roots[0].x,!!t.join,"a returning branch belongs on the right");
    }
    for(const q of g.all)if(q!==t){
      assert(abs(q.x-t.x)>g.cw||abs(q.y-t.y)>g.ch,"cards overlap");
    }
    for(const id of g.mainOnly?t.n.parents.filter(id=>!g.p.get(id).n.branch):t.n.parents){
      const p=g.p.get(id),line=Routes.route(g,p,t,t.parent!==p);
      assert(t.y>p.y,"even a secondary parent must precede its child");
      assert(line.length>=2&&line.flat().every(Number.isFinite));
      edges++;
      for(let i=1;i<line.length;i++){
        const [x,y]=line[i-1],[X,Y]=line[i];
        assert(Y>=y,"an arrow doubled back");
        assert(x===X||y===Y,"unexpected diagonal");
        for(const q of g.all){
          if(q===t||q===p)continue;
          const inside=max(x,X)>q.x-g.cw/2+.01&&min(x,X)<q.x+g.cw/2-.01&&
            max(y,Y)>q.y-g.ch/2+.01&&min(y,Y)<q.y+g.ch/2-.01;
          assert(!inside,`${id} to ${t.n.id} crosses ${q.n.id}`);
        }
      }
    }
  }
  return edges;
}
const synthetic=nodes=>({nodes,buds:{},fruits:{},seeds:{}});
const scene=tree=>Landscape.create(tree,Growth.layout(tree.nodes,896,736));
const shape=g=>g.all.map(t=>[t.n.id,t.x,t.y,t.path]);
{
  const a=make(6,"fan"),b=make(6,"fan");
  b.N5.parents=["N4"];
  const ra=Growth.layout(a,896,736),rb=Growth.layout(b,896,736);
  assert.deepEqual(shape(ra),shape(Growth.layout(a,896,736)));
  assert.notDeepEqual(shape(ra),shape(rb));
  const paint=n=>Landscape.render(scene(synthetic(n)),6);
  const before=paint(a),after=paint(b),pixels=changed(before,after);
  assert(pixels>500);
  a.N4.title="Change title only";
  assert.deepEqual(shape(ra),shape(Growth.layout(a,896,736)));
  assert.equal(changed(before,paint(a)),0);
  console.log("OK  6 nodes, reparent N5 from N0 to N4 ·",pixels,"pixels changed · renaming and repeat render stable");
}
{
  const tree=synthetic(make(1,"line"));
  const bare=scene(tree);
  const pins=()=>scene(tree).records.map(p=>p.kind);
  assert.deepEqual(pins(),[]);
  tree.buds.B={node:"N0",action:"new"};
  assert.deepEqual(pins(),["bud"]);
  tree.fruits.F={node:"N0",id:"F"};
  tree.seeds.S={fruit:"F"};
  assert.deepEqual(pins(),["bud","fruit","seed"]);
  assert(changed(Landscape.render(bare,1),Landscape.render(scene(tree),1))>100);
  tree.buds.B.action="grown";tree.seeds.S.sprout="N1";
  assert.deepEqual(pins(),["fruit"]);
  assert.equal(Routes.brief({question:"First question?"}),"First question?");
  assert.equal(Routes.brief({question:"Question",decision:{reason:"Evidence note"}}),"Evidence note");
  assert.equal(Routes.brief({summary:"A short summary",decision:{reason:"Decision"}}),"A short summary");
  const measurement="Error fell to 2.5 mm. Repeat at low light.";
  assert.equal(Routes.brief({summary:measurement}),measurement);
  assert.equal(Routes.brief({question:measurement}),"Error fell to 2.5 mm.");
  console.log("OK  single sapling, real record sprites only, retired sprouts, three summary sources");
}
let edgeCount=0,views=0;
const sizes=[[1037,834],[922,654],[682,702],[820,845],[320,428],[393,536]];
const demo=read("examples/paper-flight");
for(const tree of [demo,synthetic(make(19,"mix",2)),synthetic(make(24,"line"))]){
  const nodes=tree.nodes;
  const positions=g=>g.all.map(t=>[t.n.id,t.x,t.y]);
  const reference=Routes.layout(nodes,1037,834,true);
  const spine=Routes.layout(nodes,1037,834,true,true);
  assert.deepEqual(spine.all.map(t=>t.n.id),reference.trunk.map(t=>t.n.id));
  assert(spine.all.every((t,i)=>t.row===i));
  edgeCount+=inspectEdges(spine);views++;
  for(const [w,h] of sizes){
    const g=Growth.layout(nodes,w,h);
    inspectTree(g,nodes);
    const chart=Routes.layout(nodes,w,h,true);
    if(!chart.column)assert.deepEqual(positions(chart),positions(reference),"window size rerouted the graph");
    if(!tree.config&&w>=640)assert(chart.height>h&&chart.fit<1);
    edgeCount+=inspectEdges(chart);views++;
    if(w<590){edgeCount+=inspectEdges(Routes.layout(nodes,w,h,false));views++}
  }
  const s=scene(tree),n=s.items.length;
  const original=Landscape.render(s,n);
  let frame=Landscape.render(s,0),peak=0;
  assert.equal(changed(frame,s.base),0);
  for(let i=1;i<=n;i++){
    const next=Landscape.render(s,i);
    assert(changed(frame,next)>20,"new node invisible at "+i);
    const start=Landscape.render(s,i+.001);
    peak=max(peak,changed(next,start));
    frame=next;
  }
  assert(peak<original.w*original.h*.002,"sudden crown change at a branch boundary");
  assert.equal(changed(original,frame),0);
  assert.equal(changed(original,Landscape.render(scene(tree),n)),0);
  console.log("OK ",tree.config?.title||"Synthetic","·",n,"reachable stages, repeatable, largest change over .001 step at a join",peak,"pixels");
}
const history=Growth.ancestors(Growth.topology(demo.nodes),"M4");
assert.deepEqual(history,new Set(["M1","M2","D2","M3","M4"]));
let total=0;
for(const mode of ["fan","arm","line","mix"])for(const n of [4,9,17,31,56,105]){
  for(let j=0;j<(mode==="mix"?5:1);j++){
    const nodes=make(n,mode,j);
    for(const [w,h] of [[1036,834],[1280,580],[320,326],[520,740]]){
      inspectTree(Growth.layout(nodes,w,h),nodes);total++;
    }
    for(const [w,h] of [[1036,834],[760,606],[369,665],[1600,430]]){
      edgeCount+=inspectEdges(Routes.layout(nodes,w,h,true));views++;
    }
  }
}
console.log("OK  primary/graft ancestry ·",total,"synthetic trees, 4–105 questions, in bounds above root");
console.log("OK ",edgeCount,"connections across",views,"charts, no overlapping cards or lines through other cards");
