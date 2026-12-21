"use strict";
(()=>{
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const {tree,web,examples}=JSON.parse($("#payload").textContent);
const val=Object.values, last=x=>val(x).slice(-1)[0], esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const icons={
  up:"M5 4h14M12 9v12m-6-6 6-6 6 6",
  grow:"M6 4l13 8-13 8Z",pause:"M7 5h3v14H7ZM14 5h3v14h-3Z",
  forest:"M2 17 7 8l5 9ZM7 17v4M10 13l5-10 7 14H12M16 17v4",
  route:"M5 7v10m2-5c7 0 4-7 10-7M7 12c7 0 4 7 10 7M3 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M3 19a2 2 0 1 0 4 0 2 2 0 1 0-4 0M17 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M17 19a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
  review:"M4 4v6h6M4 10a8.5 8.5 0 1 1 .9 6M12 7v5l4 2",
  chart:"M4 3v17h17M8 16v-5m5 5V5m5 11V9",
  goal:"M21 12a9 9 0 1 1-9-9M17 12a5 5 0 1 1-5-5m0 5 8-8m-4 4V4l4-2v2h2l-2 4Z",
  bud:"M12 21v-9M6 21h12M12 16Q2 17 2 8q10-1 10 8M12 12Q11 3 22 3q1 9-10 9",
  fruit:"M12 8C6 5 2 9 4 15Q6 23 12 20Q18 23 20 15C22 9 18 5 12 8ZM12 8Q11 4 9 3M13 6Q13 2 19 2Q18 6 13 6M7 13q0-1 1-2",
  seed:"M20 3C20 11 18 19 11 21C6 22 2 18 3 13C5 6 13 4 20 3ZM7 17q4-5 8-8",
  check:"M4 12l5 5L20 6",alert:"M12 3 2 20h20Zm0 6v5m0 3v.1",
  close:"M5 5l14 14M5 19 19 5",down:"m6 9 6 6 6-6",left:"m15 6-6 6 6 6",right:"m9 6 6 6-6 6",
  plus:"M4 12h16M12 4v16",minus:"M4 12h16",focus:"M3 12h3m12 0h3M12 3v3m0 12v3M5 12a7 7 0 1 0 14 0 7 7 0 1 0-14 0M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
  fit:"M3 9V3h6M15 3h6v6M3 15v6h6m6 0h6v-6",
  offline:"M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",live:"M3 5h18v12H3ZM8 21h8m-4-4v4m-5-10 3 2 6-5",
  doc:"M5 3h10l4 4v14H5ZM14 3v5h5M9 12h6m-6 4h5",panel:"M3 4h18v16H3Zm11 0v16",
  list:"M4 6h.1M8 6h13M4 12h.1M8 12h13M4 18h.1M8 18h13",
  info:"M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M12 11v5m0-9v.2",
  stop:"M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M9 12h6",
  merge:"M6 3v18m-4-4 4 4 4-4M18 3v4c0 6-12 2-12 8"
};
const icon=name=>`<svg viewBox="0 0 24 24" class="ico ${name}" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
const btn=(action,text,glyph="",cl="",id="",desc="")=>`<button type="button" data-act="${action}" data-id="${esc(id)}" class="${cl}" ${desc?'aria-label="'+esc(desc)+'" title="'+esc(desc)+'"':""}>${glyph?icon(glyph):""}${text}</button>`;
const states={done:"Done",stopped:"Stopped",open:"Open",current:"Current",hold:"Deferred",merged:"Merged"};
const actions={new:"New bud",grown:"Branched",sleep:"Dormant",answered:"Answered",withdrawn:"Withdrawn",linked:"Linked"};
const tag=(name,label,glyph="")=>`<span class="tag ${name}">${glyph?icon(glyph):""}${esc(label)}</span>`;
const status=n=>tag(n.state,states[n.state]);
const block=(title,body,glyph)=>`<section class="block"><h3>${glyph?icon(glyph):""}${esc(title)}</h3>${body}</section>`;
const mini=s=>`<p class="sub">${esc(s)}</p>`;
const para=s=>`<p>${esc(s)}</p>`;
const risk=o=>o.risks?.length?tag("warn","Needs review "+o.risks.join(", "),"alert"):"";
const row=html=>`<div class="row">${html}</div>`;
const nf=v=>Number(v.toPrecision(6)).toLocaleString("en-US",{maximumSignificantDigits:6});
const fmtDate=d=>new Intl.DateTimeFormat("sv-SE",{timeZone:tree.config.zone}).format(new Date(d));
const drawer=$("#drawer"),stage=$("#stage"),panel=$("#panel"),canvas=$("#terrain"),ctx=canvas.getContext("2d");
const dialog=$("#sheet"),sheet=$("#sheet-body"),detail=$("#detail");
const keyPrefix="rt.v2."+tree.config.project;
const storage={
  get(k){try{return localStorage.getItem(keyPrefix+k)}catch{return null}},
  set(k,v){try{localStorage.setItem(keyPrefix+k,v);return true}catch{return false}},
  remove(k){try{localStorage.removeItem(keyPrefix+k)}catch{}}
};
let s=tree,selection=tree.nodes[tree.focus]?tree.focus:tree.trunk,forest=true,
    draft=[],map,hover=null,tracing=true,scale=1,minScale=.2,pan={x:0,y:0},w,h,dpr,markers=[],timer,locked=false;
let mainOnly=false,branchBookmark=null,autoHidden=false;
const known={bud:"buds",fruit:"fruits",seed:"seeds"};
const has=(table,key)=>Object.prototype.hasOwnProperty.call(table,key);
const nonempty=(str,max)=>typeof str==="string"&&str.trim().length>0&&str.length<=max;
let damagedDraft=false;
function attach(ev){
  if(!ev||!has(known,ev.op)||typeof ev.id!=="string"||!/^[BFS][a-f0-9]{16}$/.test(ev.id))return false;
  const group=known[ev.op],prior=s[group][ev.id];
  if(prior)return Object.keys(ev).every(k=>k==="op"||JSON.stringify(prior[k])===JSON.stringify(ev[k]));
  const item={id:ev.id,staged:true,risks:[]};
  if(ev.op==="seed"){
    if(!has(s.fruits,ev.fruit)||!nonempty(ev.question,500)||!nonempty(ev.test,500))return false;
    Object.assign(item,{question:ev.question,test:ev.test,fruit:ev.fruit,risks:s.fruits[ev.fruit].risks});
  }else{
    if(!has(s.nodes,ev.node))return false;
    item.node=ev.node;
    if(ev.op==="bud"){
      if(!nonempty(ev.text,500))return false;
      Object.assign(item,{text:ev.text,action:"new",history:[]});
    }else{
      if(!has(s.reviews,ev.review)||!nonempty(ev.title,80)||!nonempty(ev.value,500)
        ||!Array.isArray(ev.sources)||!ev.sources.length||!ev.sources.every(k=>typeof k==="string"&&has(s.evidence,k)))return false;
      Object.assign(item,{title:ev.title,value:ev.value,review:ev.review,sources:ev.sources,risks:ev.sources.filter(k=>s.risks[k])});
    }
  }
  s[group][ev.id]=item;
  draft.push(ev);
  return true;
}
if(!web){
  try{
    const data=JSON.parse(storage.get(".draft")||"[]");
    if(!Array.isArray(data)||data.length>100)damagedDraft=true;
    else for(const event of data)if(!attach(event))damagedDraft=true;
  }catch{damagedDraft=true}
}
function notice(message){
  const toast=$("#toast");toast.textContent=message;toast.hidden=false;
  clearTimeout(timer);timer=setTimeout(()=>toast.hidden=true,3600);
}
const openSheet=(title,html)=>{
  $("#sheet-title").textContent=title;
  sheet.innerHTML=html;
  if(!dialog.open)dialog.showModal();
  sheet.scrollTop=0;
};
const nodeLink=(id,label="")=>{
  const n=s.nodes[id];
  return btn("select",`<b>${esc(id)}</b><span>${esc(label||n.title)}</span>${status(n)}${icon("right")}`,"","linkrow",id);
};
const evLink=id=>btn("evidence",`<span>${esc(s.evidence[id].title)}</span>${icon("right")}`,s.risks[id]?"alert":"doc","linkrow",id);
const evidenceOf=n=>val(s.evidence).filter(e=>e.node===n.id);
const seedsOf=id=>val(s.seeds).filter(t=>t.fruit===id);
const onNode=(group,id)=>val(s[group]).filter(t=>t.node===id);
const relevant=(n)=>[...new Set([...(n.decision?.sources||[]),...evidenceOf(n).map(e=>e.id)])];
function header(){
  document.title=s.config.title+" · Research Tree";
  $("#project").innerHTML=btn("projects",`<span>${esc(s.config.title)}</span>${icon("down")}`)+(s.config.example?"<em>Example</em>":"");
  const count=(n)=>n?`<b>${n}</b>`:"";
  $("#nav").innerHTML=btn("goals","Goal","goal")+btn("reviews","Review"+count(fmtDate(Date.now())>=last(s.reviews).due?1:0),"review")+
    btn("metrics","Metrics","chart")+btn("buds","Buds"+count(val(s.buds).filter(b=>b.action==="new").length),"bud")+
    btn("fruit","Fruit"+count(val(s.fruits).length),"fruit")+
    btn("sync",web?"Connected":"Offline",web?"live":"offline","","",web?"Local writes and revision":"Offline drafts and export");
  const sync=$("#syncInfo");sync.hidden=!draft.length&&!val(s.risks).length&&!damagedDraft;
  sync.innerHTML=(damagedDraft?btn("sync","Back up disputed drafts","alert"):"")+
    (draft.length?`${draft.length} pending ${draft.length===1?"record":"records"} ${btn("export","Export")}${btn("sync","Import help")}`:"")+
    (val(s.risks).length?btn("risks",val(s.risks).length+(val(s.risks).length===1?" source needs review":" sources need review"),"alert"):"");
  $("#modes").innerHTML=btn("forest","Tree","forest")+btn("abstract","Roadmap","route");
  for(const b of $$("#modes button"))b.setAttribute("aria-pressed",String((b.dataset.act==="forest")===forest));
  $("#board").classList.toggle("abstract",!forest);
  $("#board").setAttribute("aria-label",forest?"Zoomable research tree":"Research roadmap");
  stage.setAttribute("aria-label",forest?"Pan with the arrow keys and zoom with + or −. Select a node for details.":
    "Read the main path from top to bottom. Pan with the wheel or arrow keys. Hold Ctrl or Command while scrolling to zoom. Press Home for the first question or End for the last.");
  $("#grow").hidden=!forest;
  $("#grow").innerHTML=icon("grow")+"<span>Play growth</span>";
  const spine=$("#spine");
  spine.hidden=forest||!val(s.nodes).some(n=>n.branch);
  spine.innerHTML=icon(mainOnly?"route":"list")+"<span>"+(mainOnly?"Show branches":"Main path only")+"</span>";
  spine.title=mainOnly?"Show all questions and merges":"Read just the main questions in order";
  spine.setAttribute("aria-pressed",String(mainOnly));
  drawer.innerHTML=icon("panel")+(!forest&&panel.hidden?"<span>Details</span>":"");
  drawer.title=panel.hidden?"Show details":"Hide details";drawer.setAttribute("aria-label",drawer.title);
  drawer.setAttribute("aria-expanded",String(!panel.hidden));
  $("#zoom").innerHTML=btn("out","","minus","","","Zoom out")+(forest?'<span></span>':btn("actual","<span></span>","","actual","","Reset to reading size"))+btn("in","","plus","","","Zoom in")+
     "<i></i>"+btn("fit","","fit","","","Overview")+btn("focus","","focus","","","Find current question");
  $("#legend").innerHTML=forest?btn("buds","Buds","bud","key")+btn("fruit","Fruit","fruit","key")+btn("seeds","Seeds","seed","key"):
      btn("start","Start","up","","","Start at the first main question")+"<i></i>"+btn("prev","","left","","","Previous main question")+
      '<span id="stepIndex"></span>'+btn("next","","right","","","Next main question");
  if(forest)$("#legend").insertAdjacentHTML("beforeend",btn("trace","Trace","route","","","Highlight the path to this node"));
  const track=$("[data-act=trace]");
  if(track)track.setAttribute("aria-pressed",String(tracing));
  $("#dismiss").innerHTML=icon("close");
}
function budCard(b,withNode=false){
  const h=b.history?.at(-1);
  return `<div class="item soft">${row(tag("new",actions[b.action],"bud")+(b.staged?tag("open","Draft"):"")+risk(h||{}))}
    ${para(b.text)}${h?mini(h.reason)+(h.target?nodeLink(h.target):"")+(h.sources||[]).map(evLink).join(""):""}
    ${withNode?nodeLink(b.node):""}</div>`;
}
function seedCard(t){
  return `<div class="item">${row(tag("seed",t.sprout?"Sprouted":"Seed","seed")+risk(t)+(t.staged?tag("open","Draft"):""))}
    ${para(t.question)}${mini("First step · "+t.test)}${t.sprout?nodeLink(t.sprout):""}</div>`;
}
function fruitCard(f,withNode=false){
  return `<div class="item warm">${row(tag("fruit","Fruit","fruit")+risk(f)+tag("open",f.review)+(f.staged?tag("open","Draft"):""))}
    <h3>${esc(f.title)}</h3>${para(f.value)}${f.sources.map(evLink).join("")}
    ${withNode?nodeLink(f.node):""}${seedsOf(f.id).map(seedCard).join("")}
    ${!f.risks?.length?btn("seed","Save a seed","seed","small outline",f.id):""}</div>`;
}
function planCard(t){
  const results=val(s.evidence).filter(e=>e.plan===t.id);
  return `<div class="item">${row(tag("open",t.id+" · "+fmtDate(t.at)) +tag(results.length?"done":"current",results.length?"Observed":"Awaiting test"))}
    ${para(t.hypothesis)}${mini("Method · "+t.test)}${mini("Prediction · "+t.expect)}
    ${mini("If supported · "+t.accept)}${mini("If rejected · "+t.reject)}${results.map(e=>evLink(e.id)).join("")}</div>`;
}
function metricCard(m){
  const b=s.metrics[m.baseline];
  const delta=b?(m.delta>0?"+":"")+nf(m.delta):"";
  const adverse=m.direction==="lower"?m.delta>0:m.direction==="higher"&&m.delta<0;
  return `<div class="item">${row(`<strong>${esc(m.name)}</strong>`+tag("open",m.node)+risk(m))}
     <div class="row"><span class="numeral">${nf(m.value)}</span>${esc(m.unit)}
     ${b?`<span class="delta ${adverse?"lower":""}">Δ ${delta}</span>`:""}</div>
     ${para(m.label)}${b?mini("Baseline · "+b.label+" · "+nf(b.value)+" "+b.unit):""}
     ${mini(m.context)}${evLink(m.evidence)}</div>`;
}
function inspect(){
  if(replay&&!activeCount()){
    const goal=last(s.goals);
    $("#panel-head").innerHTML=tag("current",goal.id)+tag("open","Research goal")+btn("list","All nodes","list");
    detail.innerHTML="<h1>"+esc(goal.title)+"</h1>"+block("Constraints",para(goal.limits),"goal")+block("Basis",para(goal.basis),"doc");
    detail.scrollTop=0;
    $("#actions").innerHTML=btn("goals","Goal history","goal","outline");
    return;
  }
  const n=s.nodes[selection],d=n.decision,cur=n.id===s.focus,latest=last(s.reviews);
  const plans=onNode("plans",n.id),buds=onNode("buds",n.id),fruits=onNode("fruits",n.id),measures=onNode("metrics",n.id);
  const refs=relevant(n),outgoing=val(s.nodes).filter(x=>x.parents.includes(selection));
  $("#panel-head").innerHTML=`<span>${esc(n.id)}</span>${status(n)}${tag("open",n.branch?"Branch":"Main")}${btn("list","All nodes","list")}`;
  let html=`<h1>${esc(n.title)}</h1><p class="lead">${esc(n.question)}</p>${risk(n)}`;
  if(cur)html+=`<section class="item soft">${row(tag("current","Next test","focus"))}${para(latest.test)}${risk(latest)}</section>`;
  if(n.reopens)html+=block("Reopened from",nodeLink(n.reopens),"review");
  if(n.seed)html+=block("Grew from a seed",seedCard(s.seeds[n.seed]),"seed");
  if(n.summary||n.caption)html+=block("Summary",(n.caption?mini(n.caption):"")+(n.summary?para(n.summary):""),"info");
  if(d)html+=block(d.state==="merged"?"Merged into the main path":d.state==="stopped"?"Why we stopped":"Decision",para(d.reason)+(d.reopen?mini("Reopening criteria · "+d.reopen):"")+(d.into?nodeLink(d.into):""),"check");
  if(refs.length)html+=block("Evidence",mini(s.evidence[refs[0]].result)+refs.map(evLink).join(""),"doc");
  if(plans.length)html+=block("Hypothesis and criteria",plans.map(planCard).join(""),"goal");
  if(buds.length)html+=block("Buds",buds.map(b=>budCard(b)).join(""),"bud");
  if(fruits.length)html+=block("Fruit",fruits.map(f=>fruitCard(f)).join(""),"fruit");
  if(measures.length)html+=block("Metric comparisons",measures.map(metricCard).join(""),"chart");
  if(n.parents.length)html+=block("From",n.parents.map(id=>nodeLink(id)).join(""),"left");
  if(outgoing.length)html+=block("Next questions",outgoing.map(m=>nodeLink(m.id)).join(""),"right");
  detail.innerHTML=html;detail.scrollTop=0;
  $("#actions").innerHTML=btn("bud","Add a bud","bud","primary",n.id)+
    (refs.length?btn("record","Mark as fruit","fruit","outline",n.id):btn("reviews","Reviews","review","outline"));
}
function evidence(id){
  const e=s.evidence[id],plan=s.plans[e.plan],children=val(s.evidence).filter(t=>t.depends.includes(id));
  const used=s.decisions.filter(d=>d.sources.includes(id)),dependent=val(s.metrics).filter(m=>m.evidence===id);
  const fruit=val(s.fruits).filter(f=>f.sources.includes(id));
  const preview=e.excerpt?`<details><summary>View text snapshot${e.truncated?" (first 15 KB)":""}</summary><pre>${esc(e.excerpt)}</pre></details>`:"";
  openSheet(e.title,row(tag("open",id)+(s.risks[id]?tag("warn",s.risks[id].join(" / "),"alert"):tag("done","File fingerprint verified","check"))) +
    block("Result",para(e.result))+ block("Scope",para(e.scope))+
    block("Source",`<code>${esc(e.path)}</code>`+mini(e.method||"")+preview+mini("SHA-256 · "+e.sha256)+
      (e.locations||[]).map(move=>mini("Previous path · "+move.previous+" · "+move.reason)).join(""))+
    (plan?block("Advance plan",planCard(plan)):"")+(e.depends.length?block("Direct inputs",e.depends.map(evLink).join("")):"")+
    (children.length?block("Downstream evidence",children.map(t=>evLink(t.id)).join("")):"")+
    (used.length?block("Decisions citing this source",used.map(d=>nodeLink(d.node)).join("")):"")+
    (dependent.length?block("Metrics",dependent.map(m=>mini(m.name+" · "+m.label)).join("")):"")+
    (fruit.length?block("Related fruit",fruit.map(f=>mini(f.title)).join("")):"")+block("Question",nodeLink(e.node)));
}
function library(which){
  if(which==="goals"){
    const goals=val(s.goals).reverse();
    openSheet("Research goal",goals.map((g,i)=>`<div class="item ${i?"":"soft"}">${row(tag("done",g.id)+(i?"":tag("current","Current version")))}
      <h3>${esc(g.title)}</h3>${para(g.limits)}${mini("Basis · "+g.basis)}</div>`).join("")+block("Review interval",para(s.config.interval+(s.config.interval===1?" day · ":" days · ")+s.config.zone)));
  }else if(which==="list"){
    openSheet("Research questions · "+val(s.nodes).length,
      '<input type="search" id="search" placeholder="Search by ID, title or question" aria-label="Search nodes">'+
      '<div id="results">'+val(s.nodes).map(n=>nodeLink(n.id)).join("")+'</div>');
    const input=$("#search");
    input.oninput=()=>{
      const q=input.value.trim().toLowerCase();
      const hits=val(s.nodes).filter(n=>[n.id,n.title,n.question,n.summary,states[n.state]].join(" ").toLowerCase().includes(q));
      $("#results").innerHTML=hits.map(n=>nodeLink(n.id)).join("")||mini("No matching questions.");
    };
    input.onkeydown=e=>{if(e.key==="Enter")$("#results button")?.click()};
    if(innerWidth>790)input.focus();
  }else if(which==="reviews"){
    openSheet("Review history",val(s.reviews).reverse().map((r,i)=>{
      const figs=val(s.fruits).filter(f=>f.review===r.id);
      const due=!i&&fmtDate(Date.now())>=r.due;
      return `<section class="item">${row(tag("open",r.id+" · "+fmtDate(r.at))+tag("done",r.goal)+risk(r)+(due?tag("warn","Review due"):""))}
        <h3>${esc(r.title)}</h3>${para(r.reason)}${mini("Next · "+r.test)}
        ${s.nodes[r.focus]?nodeLink(r.focus):mini(r.focus)}${mini("Early review trigger · "+r.trigger)}${mini("Next review · "+r.due)}
        ${(r.sources||[]).map(evLink).join("")}${figs.map(f=>fruitCard(f)).join("")}
        ${!i&&val(s.evidence).length?btn("record","Mark a finding as fruit","fruit","outline small",selection):""}</section>`;
    }).join(""));
  }else if(which==="metrics"){
    const costs=new Map();
    for(const c of val(s.costs)){
      if(c.risks.length)continue;
      const name=c.name+" · "+c.unit;
      costs.set(name,(costs.get(name)||0)+c.value);
    }
    openSheet("Metrics and resources",block("Baseline comparisons",val(s.metrics).map(metricCard).join("")||mini("No records yet. Compare only metrics that share a name, unit, context and direction."),"chart")+
      block("Resource use",Array.from(costs,([key,v])=>row(`<b>${esc(key)}</b> · ${nf(v)}`)).join("")+
        (val(s.costs).map(c=>`<div class="item">${risk(c)}${para(c.name+" · "+nf(c.value)+" "+c.unit)}${mini(c.note||c.node)}${evLink(c.evidence)}</div>`).join("")||mini("No resource use recorded.")),"chart")+
      block("Advance plans",val(s.plans).map(planCard).join("")||mini("No advance plans."),"goal"));
  }else if(which==="buds"){
    openSheet("Buds · Your ideas",btn("bud","Add a bud","bud","primary",selection)+
       (val(s.buds).reverse().map(b=>budCard(b,true)).join("")||para("No buds yet. Choose a question and jot down an idea.")));
  }else if(which==="fruit"){
    openSheet("Fruit and seeds",(val(s.evidence).length?btn("record","Mark as fruit","fruit","primary",selection):"")+
       (val(s.fruits).reverse().map(f=>fruitCard(f,true)).join("")||para("During review, mark a useful tool, method or finding supported by evidence.")));
  }else if(which==="seeds"){
    openSheet("Seeds",val(s.seeds).reverse().map(t=>block(s.fruits[t.fruit].title,
      seedCard(t)+nodeLink(s.fruits[t.fruit].node),"fruit")).join("")||
      para("Open a fruit record to save your next question as a seed.")+btn("fruit","View fruit","fruit","outline"));
  }else if(which==="risks"){
    openSheet("Check evidence",val(s.evidence).filter(e=>s.risks[e.id]).map(e=>`<div class="item problem">${evLink(e.id)}${para(s.risks[e.id].join(" / "))}${nodeLink(e.node)}</div>`).join("")+
        block("Affected records",["nodes","reviews","fruits","seeds","metrics","costs","buds"].map(k=>val(s[k]).filter(r=>r.risks?.length).map(r=>mini(r.id+" · "+(r.title||r.question||r.name||r.text))).join("")).join("")));
  }else if(which==="projects"){
    const list=web?.projects||examples||[];
    openSheet("Projects and examples",row(tag("current",s.config.title)+tag("open",s.config.example?"Independent example":"This project"))+para(last(s.goals).title)+
      (list.length>1?block("Switch example",list.map(l=>`<a class="project-link" href="${esc(l.url)}">${esc(l.name)}</a>`).join("")):"")+
      block("How to read the tree",mini("Each project grows one tree. The roots hold the goal. The trunk carries the main questions. Use “Trace” to follow a branch back to its source. Dashed gold lines mark merges and amber leaves mark closed paths. Select a bud, fruit or seed to read its story.")+
      mini("Select “Play growth” to see questions appear in the order they were recorded. Results and status reflect the latest revision. Switch to Roadmap for a summary of each question.")+
      mini("Read the main path from top to bottom. Independent branches sit on the left. Branches on the right feed back into the main path. Select “Main path only” to hide branches. On narrow screens, cards appear in the order recorded and list their parents.")+
      mini("Scroll to pan the roadmap. Hold Ctrl or Command while scrolling to zoom. Select the percentage to restore reading size. On the tree, scrolling zooms directly. Drag to pan and pinch to zoom in either view.")));
  }else if(which==="sync"){
    openSheet(web?"Connected to local project":"Offline records",row(tag("open","Revision "+s.revision)+tag("open",s.config.zone))+
      (web?para("New buds, fruit and seeds are saved to this project. The offline page updates automatically."):para("Drafts stay in this browser. To share them with the skill, export the records and import them into the matching project.")+
      (damagedDraft?para("Some drafts do not match this snapshot. Back them up and ask Codex to review them before you clear them.")+btn("backup","Back up original drafts","offline","primary"):"")+
      (draft.length||damagedDraft?row((draft.length?btn("export","Export "+draft.length+(draft.length===1?" record":" records"),"offline","primary"):"")+btn("discard","Clear local drafts","","outline")):"")+
      block("Import into project",mini("Give the export to Codex or replace records.json with its filename and run this command in the project directory.")+`<pre>python3 ~/.codex/skills/research-tree/scripts/tree.py import records.json</pre>`)+
      block("Save directly",mini("Start the editor from the project root.")+`<pre>python3 ~/.codex/skills/research-tree/scripts/tree.py serve --open</pre>`))+
      mini("Project ID · "+s.config.project));
  }
}
const freshId=p=>p+Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>n.toString(16).padStart(2,"0")).join("");
const packet=events=>({format:"research-tree/2",project:s.config.project,base:s.head,events});
function download(raw=false){
  if(!draft.length&&!raw)return;
  const link=document.createElement("a");
  const body=raw?storage.get(".draft"):JSON.stringify(packet(draft),null,2);
  link.href=URL.createObjectURL(new Blob([body],{type:"application/json"}));
  link.download="research-"+s.config.project+"-"+(raw?"backup":draft.length)+".json";
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),5000);
}
function editor(op,id){
  if(damagedDraft)return library("sync");
  const isBud=op==="bud",isFruit=op==="record",isSeed=op==="seed";
  const title=isBud?"Add a bud":isFruit?"Mark as fruit":"Save a seed";
  const options=val(s.nodes).filter(n=>isBud||relevant(n).some(k=>!s.risks[k]));
  if(!isSeed&&!options.length)return openSheet(title,para("Add or review evidence first."));
  const targets=options.map(n=>`<option value="${esc(n.id)}" ${n.id===id?"selected":""}>${esc(n.id+" · "+n.title)}</option>`).join("");
  const label=(text,key,hint,len=500)=>`<label>${text}<textarea rows="3" name="${key}" required maxlength="${len}" placeholder="${hint}"></textarea></label>`;
  let html=isSeed?row(tag("seed","Source fruit","fruit")+`<b>${esc(s.fruits[id].title)}</b>`):`<label>Source node<select name="node">${targets}</select></label>`;
  if(isBud)html+=label("Your idea","text","One sentence is enough. The model can organize it later.");
  if(isFruit)html+='<label>Related review<select name="review">'+val(s.reviews).reverse().map(r=>
    `<option value="${r.id}">${esc(r.id+" · "+r.title)}</option>`).join("")+'</select></label>'+
    '<label>Supporting evidence<select required name="source"></select></label><label>Finding<input name="title" maxlength="80" required placeholder="A reusable tool, method or finding supported by evidence"></label>'+
    label("Independent value","value","Where else could this help? What are its limits?");
  if(isSeed)html+=label("Question to explore","question","What research could grow from this finding?")+label("First step","test","What is the smallest useful test?")+mini("The seed stays in this project. You can decide when to explore it.");
  const save=web?title:"Save offline draft";
  openSheet(title,`<form id="editor">${html}<div class="risk" role="alert" id="issue"></div>
      <div class="row end">${btn("close","Cancel")}<button class="primary" type="submit">${save}</button></div></form>`);
  const form=$("#editor"), fields=form.elements;
  if(isFruit){
    function setSources(){
      const refs=relevant(s.nodes[fields.node.value]).filter(k=>!s.risks[k]);
      fields.source.innerHTML=refs.map(k=>`<option value="${k}">${esc(k+" · "+s.evidence[k].title)}</option>`).join("");
    }
    setSources();fields.node.onchange=setSources;
  }
  const newID=freshId(isBud?"B":isFruit?"F":"S");
  form.querySelector("input,textarea").focus();
  form.onsubmit=async e=>{
    e.preventDefault();if(locked)return;
    const values=Object.fromEntries(new FormData(form));
    const submit=form.querySelector("button[type=submit]"),issue=$("#issue");
    if(Object.values(values).some(t=>!t.trim())){issue.textContent="Please enter some text.";return}
    let ev={op:isFruit?"fruit":op,id:newID,...values};
    if(isSeed)ev.fruit=id;
    if(isFruit){ev.sources=[ev.source];delete ev.source}
    if(isBud&&onNode("buds",ev.node).some(b=>b.action==="new"&&b.text===ev.text)){
      issue.textContent="This node already has an identical bud.";return
    }
    try{
      locked=true;submit.disabled=true;issue.textContent="";
      if(web){
        const response=await fetch(web.here,{method:"POST",headers:{"Content-Type":"application/json","X-Tree-Token":web.token},body:JSON.stringify(packet([ev]))});
        const body=await response.json();
        if(!response.ok){
          if(response.status===409){
            const fresh=await fetch(web.here,{cache:"no-store"});
            if(!fresh.ok)throw Error("The revision changed. Copy your text and reopen the page.");
            const doc=new DOMParser().parseFromString(await fresh.text(),"text/html");
            const snap=JSON.parse(doc.getElementById("payload").textContent);
            if(snap.tree.config.project!==s.config.project)throw Error("The project changed. Reopen the matching project.");
            s=snap.tree;redraw(false);
            throw Error("Other records were updated. The page has refreshed and your text is intact. Check the source and save again.");
          }
          throw Error(body.error||"Could not finish saving");
        }
        s=body;
      }else{
        if(draft.length>=100)throw Error("Export and import your existing drafts first");
        if(!attach(ev))throw Error("This draft belongs to a different project. Check the source.");
      }
      selection=isSeed?s.fruits[id].node:ev.node;
      dialog.close();redraw(false);
      if(!web&&!storage.set(".draft",JSON.stringify(draft))){
        openSheet("The browser did not save this draft",para("Export before closing to keep your input.")+btn("export","Export","offline","primary"));
      }else notice(web?"Saved to the local project":"Draft saved. Export it to import it into your project.");
      if(dialog.open)return;
      if(isSeed||isFruit)library("fruit");
      else focusBlock("Buds");
    }catch(err){issue.textContent=err.message;}
    finally{locked=false;submit.disabled=false}
  };
}
function focusBlock(name){
  const block=$$("#detail .block").find(b=>b.querySelector("h3").textContent.includes(name));
  if(block&&innerWidth>790)detail.scrollTop=block.offsetTop-detail.offsetTop-8;
}
function chip(n){
  const buds=onNode("buds",n.id).filter(b=>b.action==="new"||b.action==="sleep").length;
  const f=onNode("fruits",n.id),t=f.reduce((v,k)=>v+seedsOf(k.id).length,0);
  const warn=n.risks.length||evidenceOf(n).some(e=>s.risks[e.id]);
  const html=(buds?icon("bud")+(buds>1?buds:""):"")+(f.length?icon("fruit"):"")+(t?icon("seed"):"")+(warn?icon("alert"):"");
  return html?`<span class="chip">${html}</span>`:"";
}
const layer=document.createElement("canvas"),layerCtx=layer.getContext("2d");
const progress=$("#progress"),timeline=$("#timeline");
const prefersStill=matchMedia("(prefers-reduced-motion: reduce)");
let scene=null,hits=[],painted=-1,replay=null,seqFrame=0,overview=false,guides=[];
const activeCount=()=>replay?Math.floor(replay.step+.18):map.all.length;
const dimensions=()=>forest?{width:map.width,height:map.height}:{width:map.width+32,height:map.height};
const kinds={bud:"Buds",fruit:"Fruit",seed:"Seeds"};
function openRecord(id,kind){
  pickNode(id);
  const berries=onNode("fruits",id);
  const body=kind==="bud"?onNode("buds",id).filter(b=>["new","sleep"].includes(b.action)).map(b=>budCard(b,true)):
    kind==="fruit"?berries.map(f=>fruitCard(f,true)):
    berries.flatMap(f=>seedsOf(f.id).filter(t=>!t.sprout).map(t=>block(f.title,seedCard(t)+nodeLink(id),"seed")));
  openSheet(id+" · "+kinds[kind],body.join(""));
}
function putMarkers(){
  $("#marks").innerHTML=map.all.map(({n,lane,join})=>{
    const summary=Routes.brief(n),label=esc([n.id,n.title,states[n.state],summary].join(" · "));
    const title=Array.from(n.title);
    const text=esc(title.length>30?title.slice(0,29).join("")+"…":n.title);
    const symbol=chip(n),warn=symbol.includes("alert");
    const pin=`<span class="orb"><b>${esc(n.id)}</b></span>
      <span class="name"><b>${esc(n.id)}</b>${text}</span>${warn?'<i class="issue-dot">!</i>':""}`;
    const origin=n.parents.length&&(n.branch||map.column||n.parents.length>1)?"From "+n.parents.join(", "):"";
    const role=n.branch?(join?"Branch":"Side path"):"Main";
    // Preserve parent IDs when status and record markers share a narrow line.
    const source=origin&&symbol&&map.cw<270?origin:[role,origin].filter(Boolean).join(" · ");
    const badge=n.state==="merged"?tag("merged","Into "+n.decision.into):status(n);
    const card=`<span class="row"><b>${esc(n.id)}</b><span class="origin">${esc(source)}</span>${symbol}${badge}</span>
      <strong>${esc(n.title)}</strong>
      <small>${esc(summary)}</small>`;
    return `<button type="button" class="${forest?"tree":"box"}" data-node="${n.id}" data-role="${n.branch?"branch":"main"}"
      aria-label="${label}" data-state="${n.state}" aria-pressed="${n.id===selection}" ${forest?"":'data-lane="'+lane+'" title="'+label+(n.caption?" · "+esc(n.caption):"")+'"'}>
      ${forest?pin:card}</button>`;
  }).join("");
  if(forest)$("#marks").insertAdjacentHTML("beforeend", '<button type="button" id="rootGoal" data-act="goals" aria-label="Research goal '+esc(last(s.goals).id)+'">'+icon("goal")+'<span>'+esc(last(s.goals).id)+' Research goal</span></button>');
  guides=[];
  if(!forest&&!map.column&&!mainOnly){
    // Label a long vertical span when the preceding main question scrolls
    // off screen. These shortcuts never become duplicate research nodes.
    for(const t of map.trunk.slice(1)){
      const prev=t.parent;
      if(t.row-prev.row<3)continue;
      const guide=(row,target,iconName)=>{
        const el=document.createElement("button");
        el.type="button";el.className="guide";el.dataset.act="select";el.dataset.id=target.n.id;
        el.innerHTML=icon(iconName)+"<b>"+esc(target.n.id)+"</b><span>"+esc(target.n.title)+"</span>";
        el.title="Go to "+target.n.id+" · "+target.n.title;
        $("#marks").append(el);
        guides.push({el,x:t.x,y:prev.y+row*(map.ch+map.gy)});
      };
      guide(t.row-prev.row-1,prev,"up");
      if(t.row-prev.row>3)guide(1,t,"down");
    }
  }
  hits=forest?scene.records.map(p=>{
    const id=map.all[p.index].n.id;
    const b=document.createElement("button");
    b.type="button";b.className="record";b.dataset.record=p.kind;
    b.dataset.id=id;b.title=id+" · View "+kinds[p.kind].toLowerCase();
    b.setAttribute("aria-label",b.title);
    b.onclick=()=>openRecord(id,p.kind);
    $("#marks").append(b);
    return {b,p};
  }):[];
  markers=$$("#marks [data-node]").map(el=>({el,pos:map.p.get(el.dataset.node)}));
  for(const {el,pos} of markers){
    el.addEventListener("pointerenter",e=>{
      if(forest&&e.pointerType==="mouse"&&!pts.size&&!replay?.playing){hover=pos.n.id;paint()}
    });
    el.addEventListener("pointerleave",()=>{if(hover){hover=null;paint()}});
    el.addEventListener("focus",()=>{
      if(!el.matches(":focus-visible"))return;
      if(Math.abs(pos.x*scale+pan.x)>w/2-(forest?45:map.cw*scale/2)||
         Math.abs(pos.y*scale+pan.y)>h/2-(forest?58:map.ch*scale/2+76))center(pos.n.id);
    });
  }
}
function chart(reader){
  return Routes.layout(s.nodes,w,h,reader,mainOnly,$("main").clientWidth);
}
function setPanel(hidden,automatic=false){
  autoHidden=hidden&&automatic;
  panel.hidden=hidden;
  document.body.classList.toggle("full",hidden);
}
function redraw(reset=true,entering=false){
  header();inspect();measure();hover=null;
  if(reset)overview=false;
  map=forest?Growth.layout(s.nodes,w,h):chart(!overview);
  if(entering&&!forest&&!panel.hidden&&w<map.natural&&$("main").clientWidth>=map.natural){
    setPanel(true,true);
    header();measure();map=chart(true);
  }
  if(forest){
    scene=Landscape.create(s,map);
    layer.width=scene.base.w;layer.height=scene.base.h;painted=-1;
  }
  putMarkers();
  if(reset)fit();else paint();
}
function measure(){
  w=stage.clientWidth;h=stage.clientHeight;dpr=Math.min(devicePixelRatio||1,2.3);
  const ww=Math.round(w*dpr),hh=Math.round(h*dpr);
  if(canvas.width!==ww||canvas.height!==hh){canvas.width=ww;canvas.height=hh}
}
function trace(ids,count){
  ctx.lineJoin="round";ctx.lineCap="round";
  const path=new Path2D();
  for(const t of map.all){
    if(t.index>=count||!ids.has(t.n.id))continue;
    const [a,...rest]=t.path;
    path.moveTo(a.x,a.y);
    for(const b of rest)path.lineTo(b.x,b.y);
  }
  ctx.lineWidth=4/scale;ctx.strokeStyle="#572f2688";ctx.stroke(path);
  ctx.lineWidth=1.72/scale;ctx.strokeStyle="#ffe292";ctx.stroke(path);
  for(const {from:a,to:b} of map.grafts){
    if(b.index>=count||!ids.has(b.n.id))continue;
    const bow=Math.min(90/scale,Growth.dist(a,b)*.25);
    const link=new Path2D();
    link.moveTo(a.x,a.y);
    link.quadraticCurveTo((a.x+b.x)/2,Math.min(a.y,b.y)-bow,b.x,b.y);
    ctx.setLineDash([3/scale,5.5/scale]);
    ctx.lineWidth=3.3/scale;ctx.strokeStyle="#62411ba6";ctx.stroke(link);
    ctx.lineWidth=1.8/scale;ctx.strokeStyle="#fff5ad";ctx.stroke(link);
    ctx.setLineDash([]);
  }
}
// Place the active label in the least crowded quadrant, clear of the controls.
function placeName(el,x,y,points){
  const tag=el.querySelector(".name"),tw=tag.offsetWidth,th=tag.offsetHeight;
  if(!tw)return;
  const gap=w<520?15:22;
  const positions=[[x-tw*.5,y-th-gap],[x+gap,y-th*.5],[x-tw-gap,y-th*.5],[x-tw*.5,y+gap]];
  let best,score=Infinity;
  for(const [j,[x0,y0]] of positions.entries()){
    const px=Growth.clamp(x0,7,Math.max(7,w-tw-7)),py=Growth.clamp(y0,8,h-th-8);
    let cost=j+Math.abs(px-x0)+Math.abs(py-y0);
    if(py<65&&(px<320||px+tw>w-73))cost+=500;
    if(py+th>h-(replay?94:66))cost+=230;
    for(const [mx,my] of points){
      if(mx>px-12&&mx<px+tw+12&&my>py-10&&my<py+th+10)cost+=95;
    }
    if(cost<score){score=cost;best=[px,py]}
  }
  tag.style.left=(best[0]-x+el.clientWidth/2)+"px";
  tag.style.top=(best[1]-y+el.clientHeight/2)+"px";
}
function paint(){
  constrain();
  const cx=w*.5+pan.x,cy=h*.5+pan.y;
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  const stageStep=replay?.step??map.all.length;
  const count=activeCount();
  const active=hover||selection;
  const ids=forest&&(hover||tracing)?Growth.ancestors(map,active):new Set();
  if(forest){
    if(painted!==stageStep){
      Landscape.render(scene,stageStep).blit(layerCtx);
      painted=stageStep;
    }
    const sw=map.width*scale,sh=map.height*scale;
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(layer,cx-sw/2,cy-sh/2,sw,sh);
    if(ids.size){
      ctx.save();ctx.translate(cx,cy);ctx.scale(scale,scale);
      trace(ids,count);ctx.restore();
    }
  }else{
    ctx.save();ctx.translate(cx,cy);ctx.scale(scale,scale);
    Routes.draw(ctx,map,selection,scale);ctx.restore();
  }
  const marks=$("#marks");
  marks.dataset.view=forest?"forest":map.column?"column":"rich";
  if(!forest){
    marks.style.setProperty("--card-w",map.cw+"px");
    marks.style.setProperty("--card-h",map.ch+"px");
    const t=anchor(),index=t.step;
    $("#stepIndex").textContent="Main "+index+" / "+map.trunk.length;
    for(const [action,target] of [["prev",map.trunk[index-2]],["next",map.trunk[index]]]){
      const b=`#legend [data-act=${action}]`;
      $(b).disabled=!target;
      $(b).title=target?target.n.id+" · "+target.n.title:action==="prev"?"At the start":"At the last step";
    }
  }
  const dots=[];let current;
  for(const {el,pos} of markers){
    const x=cx+pos.x*scale,y=cy+pos.y*scale;
    el.hidden=forest&&pos.index>=count;
    if(el.hidden)continue;
    if(forest){
      const onPath=ids.has(pos.n.id);
      const compact=map.separation*scale<32;
      el.classList.toggle("on-path",onPath);
      el.classList.toggle("condensed",compact);
      el.classList.toggle("sign",!compact&&(onPath||!pos.n.branch||scale>1.5));
      el.classList.toggle("named",active===pos.n.id);
      if(active===pos.n.id)current=[el,x,y];
      dots.push([x,y]);
      el.style.transform="translate("+roundPx(x)+"px,"+roundPx(y)+"px) translate(-50%,-50%)";
    }else{
      el.style.transform="translate("+roundPx(x)+"px,"+roundPx(y)+"px) scale("+scale+") translate(-50%,-50%)";
    }
  }
  for(const {el,x,y} of guides){
    el.hidden=scale<.85;
    el.style.transform="translate("+roundPx(cx+x*scale)+"px,"+roundPx(cy+y*scale)+"px) scale("+scale+") translate(-50%,-50%)";
  }
  if(forest){
    const gx=cx+map.goal.x*scale,gy=cy+map.goal.y*scale;
    $("#rootGoal").style.transform="translate("+gx+"px,"+(gy+Math.min(29,h*.056,Math.max(2,h*.273-79)))+"px) translate(-50%,-50%)";
    for(const {b,p} of hits){
      b.hidden=stageStep-p.index<.92;
      if(b.hidden)continue;
      const x=cx+(p.x/scene.base.w-.5)*map.width*scale;
      const y=cy+(p.y/scene.base.h-.5)*map.height*scale;
      const size=Math.max(18,16*scene.density*scale);
      b.style.width=b.style.height=size+"px";
      b.style.transform="translate("+roundPx(x)+"px,"+roundPx(y)+"px) translate(-50%,-50%)";
      dots.push([x,y]);
    }
    if(current)placeName(...current,dots);
  }
  $("#zoom span").textContent=Math.round(scale*100)+"%";
}
const roundPx=x=>Math.round(x*dpr)/dpr;
function fit(all=false){
  overview=all;
  if(forest){
    minScale=1;scale=1;pan={x:0,y:0};
  }else{
    if(map.reader===all){
      map=chart(!all);putMarkers();
    }
    minScale=Math.min(1,map.fit);
    scale=all?minScale:1;
    const p=map.p.get(selection);
    pan=all?{x:0,y:0}:{x:-p.x,y:-p.y};
    $("#zoom [data-act=fit]").title=all?"Reset to reading size":"Overview";
  }
  paint();
}
function center(id){
  const p=map.p.get(id);if(!p)return;
  pan.x=-p.x*scale;pan.y=-p.y*scale;paint();
}
function anchor(){
  let t=map.p.get(selection);
  while(t.n.branch)t=t.parent;
  return t;
}
function toggleSpine(){
  mainOnly=!mainOnly;
  if(mainOnly){
    const base=anchor().n.id;
    branchBookmark=s.nodes[selection].branch?{base,id:selection}:null;
    selection=base;
  }else{
    if(branchBookmark?.base===selection)selection=branchBookmark.id;
    branchBookmark=null;
  }
  redraw();
}
function jumpTo(step){
  const t=map.trunk[step-1];
  if(t)pickNode(t.n.id,true,false);
}
function constrain(){
  const dim=dimensions();
  const capX=Math.max(0,(dim.width*scale-w)*.5);
  const capY=Math.max(0,((forest?dim.height:map.height)*scale-h)*.5+(forest?0:w<540?66:80));
  pan.x=Growth.clamp(pan.x,-capX,capX);pan.y=Growth.clamp(pan.y,-capY,capY);
}
function zoom(delta,x=w/2,y=h/2){
  const z=Growth.clamp(scale*delta,minScale,forest?Growth.clamp(34/map.separation,4,18):1.85);
  pan.x=x-w/2+(pan.x-x+w/2)*z/scale;pan.y=y-h/2+(pan.y-y+h/2)*z/scale;
  scale=z;constrain();paint();
}
function selectOnly(id){
  selection=id;
  for(const t of markers)t.el.setAttribute("aria-pressed",String(t.pos.n.id===id));
  inspect();
}
function pickNode(id,move=false,show=true){
  if(!s.nodes[id])return;
  if(dialog.open)dialog.close();
  if(replay)finish(false);
  if(!forest&&mainOnly&&s.nodes[id].branch){
    mainOnly=false;branchBookmark=null;selection=id;redraw();
  }
  if(show&&panel.hidden){selection=id;setPanel(false);redraw()}
  else selectOnly(id);
  if(!forest&&overview){fit(false);return}
  if(move){
    scale=Math.max(scale,forest?Growth.clamp(36/map.separation,1.18,12):1);center(id);
  }else if(!forest){
    const t=map.p.get(id);
    if(Math.abs(t.x*scale+pan.x)>w/2-map.cw*scale/2-6||
       Math.abs(t.y*scale+pan.y)>h/2-map.ch*scale/2-72)center(id);
    else paint();
  }else paint();
}

// Playback is ephemeral. A frame is a prefix of node insertion order. It never
// fabricates experiment dates or reverts the evidence underneath the tree.
const nodeCount=()=>map.all.length;
function syncPlayback(){
  const playing=!!replay?.playing;
  timeline.hidden=!replay;
  $("#board").classList.toggle("showtime",!!replay);
  if(!replay)return;
  const step=activeCount(),n=nodeCount();
  progress.max=n;progress.value=step;
  const entry=map.all[step-1];
  $("#chapter").textContent=entry?entry.n.id+" · "+entry.n.title:last(s.goals).id+" · Research starts with a goal";
  $("#position").textContent=step+" / "+n;
  $("#play").innerHTML=icon(playing?"pause":"grow");
  $("#play").setAttribute("aria-label",playing?"Pause growth":step===n?"Replay":"Resume growth");
  for(const [name,glyph] of [["prev-step","left"],["next-step","right"],["finish","close"]]){
    const b=timeline.querySelector('[data-act="'+name+'"]');b.innerHTML=icon(glyph);
    b.disabled=(name==="prev-step"&&!step)||(name==="next-step"&&step===n);
  }
}
function showStep(step,manual=false){
  if(!replay)return;
  if(manual){replay.playing=false;cancelAnimationFrame(seqFrame)}
  const prev=activeCount();
  replay.step=Growth.clamp(step,0,nodeCount());
  const n=activeCount();
  if(!n&&prev)inspect();
  if(n&&(!prev||selection!==map.all[n-1].n.id))selectOnly(map.all[n-1].n.id);
  if(manual||prev!==n)syncPlayback();
  paint();
}
function startPlay(){
  if(!replay)return;
  if(replay.step>=nodeCount())showStep(0);
  replay.playing=true;
  const start=performance.now(),base=replay.step;
  const pace=Growth.clamp(12000/nodeCount(),350,1350);
  let lastFrame=-100;
  function tick(time){
    if(!replay?.playing)return;
    const step=base+(time-start)/pace;
    if(time-lastFrame>41){
      showStep(prefersStill.matches?Math.floor(step):step);lastFrame=time;
    }
    if(step>=nodeCount()){showStep(nodeCount(),true);return}
    seqFrame=requestAnimationFrame(tick);
  }
  syncPlayback();seqFrame=requestAnimationFrame(tick);
}
function replayStart(){
  if(!forest||replay)return;
  hover=null;fit();
  replay={step:0,playing:false,origin:selection};
  syncPlayback();inspect();paint();
  $("#play").focus({preventScroll:true});
  if(!prefersStill.matches)startPlay();
  else showStep(1,true);
}
function finish(restore=true){
  if(!replay)return;
  cancelAnimationFrame(seqFrame);
  const id=restore?replay.origin:selection;
  replay=null;hover=null;syncPlayback();selectOnly(id);paint();
  if(restore)$("#grow").focus({preventScroll:true});
}
progress.addEventListener("input",()=>showStep(Number(progress.value),true));
document.addEventListener("visibilitychange",()=>{
  if(document.hidden&&replay?.playing)showStep(activeCount(),true);
});
document.addEventListener("keydown",e=>{
  if(e.key==="Escape"&&replay&&!dialog.open)finish();
});
const pts=new Map();
let dragged=false,initial,previousDist=0;
stage.addEventListener("pointerdown",e=>{
  if(e.button!==0||e.target.closest("#rootGoal,[data-record],.guide"))return;
  if(replay?.playing)showStep(replay.step,true);
  const id=e.target.closest("[data-node]")?.dataset.node;
  stage.setPointerCapture(e.pointerId);pts.set(e.pointerId,[e.clientX,e.clientY]);
  if(pts.size===1){dragged=false;initial={x:e.clientX,y:e.clientY,id}}else dragged=true;
  previousDist=0;
});
stage.addEventListener("pointermove",e=>{
  if(!pts.has(e.pointerId))return;
  const before=pts.get(e.pointerId);pts.set(e.pointerId,[e.clientX,e.clientY]);
  if(!dragged&&Math.hypot(initial.x-e.clientX,initial.y-e.clientY)<5)return;
  dragged=true;stage.classList.add("dragging");
  if(pts.size===1){
    pan.x+=e.clientX-before[0];pan.y+=e.clientY-before[1];constrain();paint();
  }else if(pts.size===2){
    const [a,b]=Array.from(pts.values()),dist=Math.hypot(a[0]-b[0],a[1]-b[1]),rect=stage.getBoundingClientRect();
    if(previousDist>0)zoom(dist/previousDist,(a[0]+b[0])/2-rect.left,(a[1]+b[1])/2-rect.top);
    previousDist=dist;
  }
});
function drop(e){
  if(!pts.has(e.pointerId))return;
  pts.delete(e.pointerId);previousDist=0;
  if(!pts.size){
    stage.classList.remove("dragging");
    if(!dragged&&initial.id&&e.type==="pointerup")pickNode(initial.id);
  }
}
for(const name of ["pointerup","pointercancel","lostpointercapture"])stage.addEventListener(name,drop);
stage.addEventListener("click",e=>{if(!e.detail&&e.target.closest("[data-node]"))pickNode(e.target.closest("[data-node]").dataset.node)});
stage.addEventListener("wheel",e=>{
  e.preventDefault();
  if(!forest&&!e.ctrlKey&&!e.metaKey){
    const unit=e.deltaMode===1?18:e.deltaMode===2?h*.8:1;
    pan.x-=unit*(e.shiftKey&&!e.deltaX?e.deltaY:e.deltaX);
    if(!e.shiftKey)pan.y-=unit*e.deltaY;
    paint();return;
  }
  const r=stage.getBoundingClientRect();
  zoom(Math.exp(Math.max(-.45,Math.min(.45,-.0028*e.deltaY))),e.clientX-r.left,e.clientY-r.top);
},{passive:false});
stage.addEventListener("keydown",e=>{
  if(!forest&&(e.key==="Home"||e.key==="End")){
    e.preventDefault();jumpTo(e.key==="Home"?1:map.trunk.length);
  }else if(e.key==="+"||e.key==="=")zoom(1.16);
  else if(e.key==="-")zoom(.86);
  else if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.key)){
    e.preventDefault();pan.x+=e.key==="ArrowLeft"?30:e.key==="ArrowRight"?-30:0;
    pan.y+=e.key==="ArrowUp"?30:e.key==="ArrowDown"?-30:0;constrain();paint();
  }
});
document.addEventListener("click",e=>{
  const b=e.target.closest("[data-act]");
  if(!b)return;
  const {act,id}=b.dataset;
  if(act==="grow"){replayStart();return}
  if(act==="toggle-play"){if(replay?.playing)showStep(replay.step,true);else startPlay();return}
  if(act==="prev-step"||act==="next-step"){showStep(activeCount()+(act==="next-step"?1:-1),true);return}
  if(act==="finish"){finish();return}
  if(replay)finish(false);
  if(act==="forest"||act==="abstract"){
    const entering=forest&&act==="abstract";
    forest=act==="forest";
    if(forest&&autoHidden)setPanel(false);
    if(forest||s.nodes[selection].branch){mainOnly=false;branchBookmark=null}
    redraw(true,entering);
    const p=map.p.get(selection);
    if(Math.abs(p.x*scale+pan.x)>w/2-55||Math.abs(p.y*scale+pan.y)>h/2-75)center(selection);
  }else if(act==="spine")toggleSpine();
  else if(act==="start")jumpTo(1);
  else if(act==="prev"||act==="next")jumpTo(anchor().step+(act==="next"?1:-1));
  else if(act==="actual")fit(false);
  else if(act==="select")pickNode(id,true);
  else if(act==="evidence")evidence(id);
  else if(act==="close")dialog.close();
  else if(act==="export")download();
  else if(act==="backup")download(true);
  else if(act==="discard"){
    openSheet("Clear offline drafts",para("This only clears local drafts that have not been imported. Confirm you have exported or imported them first.")+
       row(btn("sync","Back","","outline")+btn("clearDraft","Clear drafts","","primary")));
  }else if(act==="clearDraft"){
    storage.remove(".draft");location.reload();
  }else if(act==="trace"){tracing=!tracing;b.setAttribute("aria-pressed",String(tracing));paint()}
  else if(act==="in")zoom(1.23);
  else if(act==="out")zoom(1/1.23);
  else if(act==="focus")pickNode(s.nodes[s.focus]?s.focus:s.trunk,true,forest);
  else if(act==="fit")fit(forest||!overview);
  else if(["bud","record","seed"].includes(act))editor(act,id);
  else library(act);
});
drawer.onclick=()=>{
  if(replay)finish(false);
  setPanel(!panel.hidden);
  redraw();
};
$("#dismiss").onclick=()=>dialog.close();
dialog.addEventListener("click",e=>{
  const r=dialog.getBoundingClientRect();
  if(e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)&&!locked)dialog.close();
});
dialog.addEventListener("cancel",e=>{if(locked)e.preventDefault()});

redraw();
new ResizeObserver(()=>{
  if(w!==stage.clientWidth||h!==stage.clientHeight)redraw();
}).observe(stage);
})();
