"use strict";
// Each question contributes exactly one piece of timber. Additional parents
// are grafts, not duplicate questions. Coordinates are computed from the log.
const Growth = (() => {
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const mix = (x, y, t) => x + (y - x) * t;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  function hash(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return h >>> 0;
  }
  function rng(seed) {
    let v = seed >>> 0;
    return () => {
      v = (v + 0x6d2b79f5) | 0;
      let t = Math.imul(v ^ (v >>> 15), 1 | v);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function topology(nodes) {
    const all = [], p = new Map(), trunk = [], grafts = [];
    let tip;
    for (const n of Object.values(nodes)) {
      const parent = n.branch ? p.get(n.parents[0]) : tip;
      const t = {n, parent, children: [], grafts: [], index: all.length, size: 1, height: 1,
                 depth: parent ? parent.depth + 1 : 0, seed: hash(n.id + "|" + n.parents.join("/"))};
      if (parent) parent.children.push(t);
      if (!n.branch) {trunk.push(t);tip=t}
      for (const id of n.parents) {
        const from = p.get(id);
        if (from !== parent) {t.grafts.push(from);grafts.push({from,to:t})}
      }
      p.set(n.id,t);all.push(t);
    }
    for(let i=all.length-1;i>0;i--){
      const t=all[i];
      t.parent.size+=t.size;
      t.parent.height=Math.max(t.parent.height,t.height+1);
    }
    return {all,p,trunk,grafts};
  }

  // Interpolating along the sampled curve keeps infant branches joined to the
  // wood during playback, even on a highly curved segment.
  function point(path,f) {
    const u=clamp(f,0,1)*(path.length-1),k=Math.min(Math.floor(u),path.length-2);
    const a=path[k],b=path[k+1];
    return {x:mix(a.x,b.x,u-k),y:mix(a.y,b.y,u-k)};
  }

  function wood(a,b,main,seed) {
    const rand=rng(seed),sx=b.x-a.x,sy=b.y-a.y;
    const side=Math.sign(sx)||1;
    const bend=main?(rand()-.5)*.38:side*(rand()*.14+.045);
    const grain=(rand()-.5)*.088;
    const path=[];
    for(let j=0;j<=28;j++){
      const f=j/28;
      const arc=bend*Math.sin(Math.PI*f)+grain*Math.sin(2*Math.PI*f)+
                Math.sin(Math.PI*f)*.015*Math.sin(f*9+seed%13);
      path.push({x:mix(a.x,b.x,f)-sy*arc,y:mix(a.y,b.y,f)+sx*arc});
    }
    path[0]={x:a.x,y:a.y};path[path.length-1]={x:b.x,y:b.y};
    return path;
  }
  function nearSegment(q,a,b){
    const x=b.x-a.x,y=b.y-a.y;
    const t=clamp(((q.x-a.x)*x+(q.y-a.y)*y)/(x*x+y*y||1),0,1);
    return Math.hypot(q.x-a.x-t*x,q.y-a.y-t*y);
  }
  const orient=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  const crosses=(a,b,c,d)=>orient(a,b,c)*orient(a,b,d)<0&&orient(c,d,a)*orient(c,d,b)<0;

  function form(nodes) {
    const graph=topology(nodes),{all,trunk}=graph,base={x:0,y:0};
    const placed=[base], depth=trunk.length;
    const branches=trunk.flatMap(t=>t.children.filter(q=>q.n.branch));
    // Main stems respond to the load of the side facing the sun. Leave extra
    // vertical space above each fork for the depth of its own descendants.
    let total=0, tilt=0, left=0,right=0;
    for(const t of trunk){
      const arms=t.children.filter(q=>q.n.branch);
      const r=rng(t.seed^1724), longest=arms.reduce((len,a)=>Math.max(len,a.height),0);
      const rise=!t.parent?58:46+6*r()+Math.min(92,Math.max(0,t.parent.span-1)*13);
      total+=rise;
      tilt=tilt*.19+(r()-.5)*23;
      t.x=(t.parent?.x||0)*.42+tilt+Math.sin((t.depth+.18)*2.1)*12;
      t.y=-total;t.span=longest;t.angle=0;
      placed.push(t);
      for(const arm of arms){
        // A heavy fork is given the emptier side. Further arms share its light
        // only after the opposing side has room of its own.
        const side=left===right?((arm.seed&1)?1:-1):left<right?-1:1;
        arm.side=side;
        const demand=1+.3*arm.height+Math.sqrt(arm.size)*.5;
        if(side===1)right+=demand;else left+=demand;
      }
    }
    // Choose a growth direction using apical dominance, room to branch,
    // distance to neighbouring wood and the local horizon. No atlas of slots.
    const ordered=branches.slice().sort((a,b)=>b.size-a.size||a.index-b.index);
    const queue=[];
    for(const arm of ordered){
      const phi=.97+(1+arm.parent.y/total)*.16+(rng(arm.seed)()-.5)*.26;
      // A lateral shoot that outgrows the main line bends toward the light.
      const upward=clamp((arm.height*46-total)/185,0,1);
      queue.push({t:arm,angle:phi*arm.side,side:arm.side,level:0,upward});
    }
    const occupied=placed.slice();
    for(let i=0;i<queue.length;i++){
      const {t,angle,side,level,upward}=queue[i],a=t.parent;
      const r=rng(t.seed^81723),extent=1+a.y/total;
      const len=level===0
        ? (74+extent*34+Math.min(16,depth*3)-Math.min(39,t.height*7))*(.94+r()*.13)
        : (43+r()*10)*(t.children.length?.96:1.17);
      let best=null;
      const count=all.length>200?24:46;
      const consider=(rad,reach,penalty)=>{
        const b={x:a.x+Math.sin(rad)*reach,y:a.y-Math.cos(rad)*reach};
        if(b.y>-45)return;
        let score=penalty+Math.max(0,b.y-a.y-4)*.48+
           Math.max(0,side*-b.x)*3+
           Math.max(0,Math.abs(b.x)-Math.max(115,total*.66))*.24+
           Math.max(0,-b.y-total-45)*.26*(1-upward);
        if(best&&score>best.score)return;
        for(const q of occupied){
          if(q===a)continue;
          const clearance=Math.hypot(q.x-b.x,q.y-b.y);
          score+=Math.max(0,49-clearance)*2+Math.max(0,38-clearance)*20;
          if(clearance<reach+22)score+=Math.max(0,22-nearSegment(q,a,b))*3;
          if(q.parent&&q.parent!==a){
            score+=Math.max(0,23-nearSegment(b,q.parent,q))*2;
            if(crosses(a,b,q.parent,q))score+=110;
          }
          if(best&&score>best.score)break;
        }
        if(!best||score<best.score)best={...b,angle:rad,score};
      };
      for(let k=0;k<count;k++){
        const turn=(k===0?0:Math.ceil(k/2)*(k%2===0?1:-1))*(count>30?.115:.198);
        consider(angle+turn,len*(1+(k%3===0&&k>1?.24:0)),Math.abs(turn)*14);
      }
      // A fan with many siblings may have no space left at normal reach.
      // Try successive rings above the roots instead of burrowing underground.
      if(!best||best.score>60){
        const rings=Math.min(15,Math.ceil(Math.sqrt(all.length))+1);
        for(let j=1;j<=rings;j++){
          const radius=len+43*j,steps=7+2*j;
          for(let k=-steps;k<=steps;k++){
            const turn=k/steps*1.54;
            consider(turn,radius,Math.abs(turn-angle)*12+16*j);
          }
          if(best&&best.score<60+16*j)break;
        }
      }
      Object.assign(t,best);occupied.push(t);
      const kids=t.children.slice().sort((a,b)=>b.size-a.size||a.index-b.index);
      for(let j=0;j<kids.length;j++){
        const turn=(j%2===1?1:-1)*Math.ceil(j/2)*Math.min(1.04,3.9/kids.length);
        const target=t.angle*.38+side*(j===0&&kids[j].height>1?.81:.49)+turn*side+(r()-.5)*.45;
        const light=side*(.22+.43*Math.cos(level*.72))+.64*turn;
        queue.push({t:kids[j],angle:mix(target,light,upward*clamp((level+1)*.28,0,1)),
                    side,level:level+1,upward});
      }
    }
    // Widen the fan for trees with long, slender leading shoots.
    const xx=all.map(t=>t.x),yy=all.map(t=>t.y);
    const spread=Math.max(...xx)-Math.min(...xx);
    const wide=branches.length?clamp(-Math.min(...yy)*1.48/(spread+10),.88,1.46):1;
    for(const t of all)t.x*=wide;
    return graph;
  }

  function layout(nodes,w,h){
    const graph=form(nodes),{all,trunk}=graph;
    const tiny=w<520;
    const few=all.length<=3;
    const xs=all.map(t=>t.x),xs0=Math.min(0,...xs),xs1=Math.max(0,...xs);
    const top=Math.min(...all.map(t=>t.y)),mid=(xs0+xs1)/2;
    // Fit the crown, not a fixed background. The floor and island are stable.
    const ground=h*(tiny?.727:.748);
    const space=Math.max(1,ground-Math.max(tiny?62:78,h*.102));
    const spread=xs1-xs0,room=Math.max(1,w-(tiny?32:55));
    // The island can shift only so far. Bound the longer arm separately to
    // keep a one-sided line of inquiry on screen even when the trunk is short.
    const edge=(room*.5+w*.19)/(Math.max(xs1,-xs0)+56.5);
    const scale=Math.min(room/(spread+113),space/(-top+56),edge,
                         Math.min(w,h)/(few?220:265));
    // Reserve space for the root flare on very deep graphs. Uniform scaling
    // would put the first fork inside the turf and cut off the terminal leaves.
    const stem=clamp((-top-400)/240,0,1);
    const gap=Math.max(0,Math.min(104,space*.22)-scale*58)*stem;
    const rise=Math.min(scale,(space-gap-stem*space*.075)/(-top+56));
    const center=clamp(-mid*scale,-w*.19,w*.19);
    const goal={x:center,y:ground-h/2};
    for(const t of all){
      t.x=goal.x+t.x*scale;
      t.y=goal.y+t.y*rise-gap;
    }
    for(const t of all)t.path=wood(t.parent||goal,t,!t.n.branch,t.seed);
    let separation=Infinity;
    for(const t of all)for(const q of all)if(q.index<t.index)separation=Math.min(separation,dist(t,q));
    graph.goal=goal;graph.unit=scale;graph.width=w;graph.height=h;
    graph.separation=separation;
    graph.trunkCount=trunk.length;
    return graph;
  }

  function ancestors(graph,id){
    const path=new Set(),stack=[graph.p.get(id)];
    while(stack.length){
      const t=stack.pop();
      if(!t||path.has(t.n.id))continue;
      path.add(t.n.id);
      stack.push(t.parent,...t.grafts);
    }
    return path;
  }
  return {topology,form,layout,hash,rng,point,clamp,mix,dist,ancestors};
})();
if(typeof module==="object"&&module.exports)module.exports=Growth;
