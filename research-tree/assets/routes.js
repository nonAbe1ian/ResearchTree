"use strict";
// A reading order, independent of the window. The centre lane is reserved
// for the trunk. A branch on the right eventually joins a main question.
// Side explorations that do not feed a later main question stay on the left.
const Routes = (() => {
  const {clamp,topology}=Growth;
  function brief(n){
    const text=(n.summary||n.decision?.reason||n.question).replace(/\s+/g," ").trim();
    if(n.summary||Array.from(text).length<=30)return text;
    // A decimal point in a measurement is not a sentence boundary.
    return text.match(/^.{7,60}?(?:[.!?](?=\s|$)|[\u3002\uff1f\uff01])/u)?.[0]||text;
  }

  function organize(nodes){
    const graph=topology(nodes);
    const {all,p,trunk}=graph;
    trunk.forEach((t,i)=>{t.step=i+1});
    for(const t of all){
      t.next=[];
      t.inputs=t.n.parents.map(id=>p.get(id));
      for(const a of t.inputs)a.next.push(t);
    }
    for(let i=all.length-1;i>=0;i--){
      const t=all[i];
      t.lane=0;
      if(!t.n.branch)continue;
      for(const b of t.next){
        const target=b.n.branch?b.join:b;
        if(target&&(!t.join||target.step<t.join.step))t.join=target;
      }
      t.lane=t.join?1:-1;
    }
    return graph;
  }

  // Each row can hold one question per lane. All incoming edges, including
  // secondary parents, must start in earlier rows. A branch needed for an
  // earlier join takes precedence, with insertion order breaking ties.
  function schedule(g){
    const ready=[[],[],[]];
    const before=(a,b)=>(a.join?.step||0)-(b.join?.step||0)||a.index-b.index;
    const add=t=>ready[1+t.lane].push(t);
    for(const t of g.all){
      t.pending=t.inputs.length;
      if(!t.pending)add(t);
    }
    let row=0;
    while(ready.some(q=>q.length)){
      const chosen=ready.filter(q=>q.length).map(q=>{
        let first=0;
        for(let i=1;i<q.length;i++)if(before(q[i],q[first])<0)first=i;
        return q.splice(first,1)[0];
      });
      for(const t of chosen){
        t.row=row;
        for(const b of t.next)if(!--b.pending)add(b);
      }
      row++;
    }
    return row;
  }

  function layout(nodes,w,h,reader=false,mainOnly=false,available=w){
    const graph=organize(nodes);
    const {trunk}=graph;
    const all=mainOnly?trunk:graph.all;
    const single=mainOnly||trunk.length===all.length;
    const left=all.some(t=>t.lane===-1),right=all.some(t=>t.lane===1);
    const natural=280+(Number(left)+Number(right))*352+32;
    // A narrow reading column is based on the whole workspace, not a
    // drawer opening and closing. Full overview keeps the lane structure.
    const column=reader&&(available<natural||w<640);
    const stacked=column||single;
    const cw=column?clamp(w-(single?38:68),216,420):single?(reader?clamp(w-58,280,448):448):280;
    const ch=108,gx=72,gy=column?24:34;
    const rows=stacked?all.length:schedule(graph);
    const first=stacked?0:Math.min(...all.map(t=>t.lane));
    const last=stacked?0:Math.max(...all.map(t=>t.lane));
    const cols=last-first+1;
    const width=column&&!single?cw+50:(cols-1)*(cw+gx)+cw+36;
    const height=(rows-1)*(ch+gy)+ch;
    for(const [i,t] of all.entries()){
      if(stacked)t.row=i;
      t.col=stacked?0:t.lane-first;
      t.x=column&&!single?(t.n.branch?23:10):(t.col-(cols-1)/2)*(cw+gx);
      t.y=(t.row-(rows-1)/2)*(ch+gy);
    }
    const fit=Math.min(1,Math.max(80,w-32)/width,Math.max(80,h-158)/height);
    const map={...graph,all,width,height,cw,ch,gx,gy,rows,cols,column,single,reader,mainOnly,fit,natural};
    const edges=[];
    for(const b of all){
      for(const a of mainOnly?(b.parent?[b.parent]:[]):b.inputs){
        const kind=!b.n.branch?(a===b.parent?"trunk":"join"):b.lane===1?"return":"side";
        const line=route(map,a,b,a!==b.parent);
        edges.push({a,b,kind,line});
      }
    }
    map.edges=edges.sort((a,b)=>Number(a.kind==="trunk")-Number(b.kind==="trunk"));
    return map;
  }

  // Horizontal segments run through the space between rows or stay in
  // adjacent gutters. The trunk is never displaced by a long side branch.
  function route(g,a,b,extra){
    const hw=g.cw/2,hh=g.ch/2;
    const {x,y}=a,X=b.x,Y=b.y;
    const bottom=[x,y+hh],top=[X,Y-hh-3];
    if(g.column&&!g.single){
      if(a.row+1===b.row&&x===X&&!extra)return [bottom,top];
      const main=!b.n.branch&&!extra;
      const lane=-hw+(main?-18:extra?-10:-2),port=main?-22:extra?-6:8;
      return [[x-hw,y+24],[lane,y+24],[lane,Y+port],[X-hw-3,Y+port]];
    }
    if(x===X){
      if((!a.n.branch&&!extra)||b.row===a.row+1||
        !g.all.some(t=>t.col===a.col&&a.row<t.row&&t.row<b.row))return [bottom,top];
      const s=a.lane||-1,lane=x+s*(hw+(extra?18:12));
      return [[x+s*hw,y+14],[lane,y+14],[lane,Y-14],[X+s*(hw+3),Y-14]];
    }
    const s=Math.sign(X-x);
    if(!a.n.branch){
      const lane=x+s*(hw+20+(a.step%3)*6);
      return [[x+s*hw,y+18],[lane,y+18],[lane,Y-22],[X-s*(hw+3),Y-22]];
    }
    if(!b.n.branch){
      const lane=X-s*(hw+g.gx-20-(b.step%3)*6);
      return [[x+s*hw,y+18],[lane,y+18],[lane,Y],[X-s*(hw+3),Y]];
    }
    const lane=x+s*(hw+13),gap=Y-hh-g.gy/2;
    return [[x+s*hw,y+18],[lane,y+18],[lane,gap],[X,gap],top];
  }

  function draw(c,g,key,scale){
    const colors={trunk:"#206349",join:"#208575",return:"#60a69a",side:"#8c9e96"};
    const drawEdge=(edge,near)=>{
      const {b,kind,line}=edge,main=kind==="trunk";
      const color=near&&!main?"#197a67":colors[kind];
      const thick=(main?3.2:near?2.5:kind==="join"?2:1.6)/Math.max(.68,Math.min(1,scale));
      const tip=line.at(-1),before=line.at(-2);
      c.beginPath();c.moveTo(...line[0]);
      for(let i=1;i<line.length-1;i++)c.arcTo(...line[i],...line[i+1],8);
      c.lineTo(...tip);
      c.strokeStyle="#f5f7f3";c.lineWidth=thick+4;c.stroke();
      c.strokeStyle=c.fillStyle=color;
      c.lineWidth=thick;
      if(!main&&["open","hold"].includes(b.n.state))c.setLineDash([5,5]);
      c.stroke();c.setLineDash([]);
      const angle=Math.atan2(tip[1]-before[1],tip[0]-before[0]);
      c.save();c.translate(...tip);c.rotate(angle);
      const d=main?9:7;
      c.beginPath();c.moveTo(.5,0);c.lineTo(-d,-d*.57);c.lineTo(-d,d*.57);c.closePath();c.fill();
      c.restore();
    };
    c.save();c.lineCap="round";c.lineJoin="round";
    const near=[],main=[];
    for(const edge of g.edges){
      if(edge.kind==="trunk")main.push(edge);
      else if(edge.a.n.id===key||edge.b.n.id===key)near.push(edge);
      else drawEdge(edge,false);
    }
    for(const edge of near)drawEdge(edge,true);
    for(const edge of main)drawEdge(edge,false);
    c.restore();
  }
  return {layout,brief,route,draw};
})();
if(typeof module==="object"&&module.exports)module.exports=Routes;
