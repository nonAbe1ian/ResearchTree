"use strict";
// Real browser and real loopback HTTP, with a copy of the demonstration data.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {once}=require('node:events'),{pathToFileURL}=require('node:url');
const {spawn,execFileSync}=require('node:child_process');
const {createInterface}=require('node:readline');
const {launch}=require('../tools/browser.cjs');
const repo=path.resolve(__dirname,'..');
const runner=path.join(process.env.RESEARCH_TREE_SKILL||path.join(repo,'research-tree'),'scripts/tree.py');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rt-ui-'));
const flight=path.join(tmp,'examples','paper-flight');
const file=dir=>pathToFileURL(path.join(dir,'roadmap/index.html')).href;
const cli=(dir,...args)=>execFileSync('python3',['-B',runner,'--project',dir,...args],{encoding:'utf8'});
const state=dir=>JSON.parse(cli(dir,'status','--json'));
const tap=(p,s)=>p.locator(s).first().click();
const menu=(p,act)=>tap(p,'nav [data-act="'+act+'"]');
const write=(p,key,text)=>p.locator('#editor [name="'+key+'"]').fill(text);
const submit=p=>tap(p,'#editor [type=submit]');
const close=p=>tap(p,'#dismiss');
const text=(p,s)=>p.locator(s).first().innerText();
const wait=(p,s)=>p.locator(s).first().waitFor({state:'visible'});
const n=o=>Object.keys(o).length;
const compare=async (p,txt)=>assert((await text(p,'#sheet-body')).includes(txt),txt+' missing in dialog');
async function scope(p,dir,live=false){
  const s=state(dir);
  assert.deepEqual(s.risks,{},'The fixture must contain all original evidence');
  assert.equal(await p.title(),s.config.title+' · Research Tree');
  assert.equal(await p.locator('#rootGoal').count(),1);
  assert.equal(await p.locator('#marks [data-node]').count(),n(s.nodes));
  assert.equal(await p.locator('#marks [aria-pressed=true]').count(),1);
  assert.equal(await text(p,'nav [data-act=sync]'),live?'Connected':'Offline');
  await tap(p,'#rootGoal');
  await compare(p,Object.values(s.goals).at(-1).title);
  await close(p);
  await tap(p,'#panel-head [data-act=list]');
  assert.equal(await p.locator('#sheet [data-act=select]').count(),n(s.nodes));
  await close(p);
}
async function grow(p,tag){
  await menu(p,'reviews');
  await tap(p,'#sheet [data-act=record]');
  await p.locator('select[name=node]').selectOption('D1');
  await p.locator('select[name=source]').selectOption('E1');
  if(tag==='Offline')await p.locator('select[name=review]').selectOption('R1');
  await write(p,'title',tag+' landing comparison');
  await write(p,'value','Keep both distance measurements.');
  await submit(p);
  await wait(p,'#sheet .warm');
  await compare(p,tag+' landing comparison');
  await tap(p,'#sheet .warm [data-act=seed]');
  await write(p,'question',tag+' · Does the launch height matter?');
  await write(p,'test','Alternate two starting heights.');
  await submit(p);
  await wait(p,'#sheet .warm .item');
  await compare(p,tag+' · Does the launch height matter?');
  await close(p);
}
async function assertLayout(p,width,height){
  await p.setViewportSize({width,height});
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const checks=await p.evaluate(()=>{
    const rect=selector=>document.querySelector(selector).getBoundingClientRect();
    const viewport=rect('#stage');
    const markers=Array.from(document.querySelectorAll('[data-node]')).map(b=>{
      const r=b.getBoundingClientRect();
      const x=r.left+r.width/2,y=r.top+r.height/2;
      const hit=document.elementFromPoint(x,y)?.closest('[data-node]');
      const inside=x>=viewport.left&&x<=viewport.right&&y>=viewport.top&&y<=viewport.bottom;
      return {id:b.dataset.node,hit:hit?.dataset.node,x,y,inside,covered:hit!==b};
    });
    return {overflow:document.documentElement.scrollWidth>innerWidth+1,
      nav:rect('nav').right>innerWidth+1,
      clipped:markers.filter(m=>!m.inside),
      covered:markers.filter(m=>m.covered)};
  });
  const message=JSON.stringify({width,height,checks});
  assert(!checks.overflow&&!checks.nav,message);
  assert.equal(checks.clipped.length,0,message);
  assert.equal(checks.covered.length,0,message);
}
const frames=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const fingerprint=p=>p.evaluate(()=>{
  const c=document.querySelector("#terrain"),ctx=c.getContext("2d");
  const pixels=new Uint32Array(ctx.getImageData(0,0,c.width,c.height).data.buffer);
  let sum=0;
  for(let i=0;i<pixels.length;i+=3)sum=(Math.imul(sum,33)^pixels[i])>>>0;
  return sum;
});
async function playback(p){
  const initial=state(flight),keys=Object.keys(initial.nodes);
  const selected=()=>p.locator("[data-node][aria-pressed=true]").getAttribute("data-node");
  const count=()=>p.locator("#marks .tree:visible").count();
  const go=i=>p.locator("#progress").fill(String(i));
  await p.goto(file(flight));
  await tap(p,"#grow");
  await wait(p,"#timeline");
  assert.equal(await p.locator("#play").getAttribute("aria-label"),"Pause growth");
  await tap(p,"#play");
  await go(1);await go(0);
  assert.equal(await count(),0);
  assert.match(await text(p,"#panel-head"),/Research goal/);
  const shots=new Set([await fingerprint(p)]);
  for(let i=1;i<=keys.length;i++){
    const id=keys[i-1];
    await go(i);
    assert.deepEqual(await p.locator("#marks .tree:visible").evaluateAll(a=>a.map(b=>b.dataset.node)),keys.slice(0,i));
    assert.equal(await selected(),id);
    assert.equal(await text(p,"#detail h1"),initial.nodes[id].title);
    shots.add(await fingerprint(p));
  }
  assert.equal(shots.size,keys.length+1);
  await tap(p,"[data-act=prev-step]");assert.equal(await count(),keys.length-1);
  await tap(p,"[data-act=next-step]");assert.equal(await count(),keys.length);
  await go(4);const four=await fingerprint(p);
  await go(keys.length);await go(4);assert.equal(await fingerprint(p),four);
  await p.keyboard.press("Escape");
  assert.equal(await selected(),initial.focus);
  await p.emulateMedia({reducedMotion:"reduce"});
  await tap(p,"#grow");assert.equal(await count(),1);
  assert.equal(await p.locator("#play").getAttribute("aria-label"),"Resume growth");
  await tap(p,"#play");
  await p.waitForFunction(()=>Number(document.getElementById("progress").value)>1);
  await tap(p,"#play");
  await go(2);await tap(p,"[data-act=abstract]");
  assert.equal(await selected(),keys[1]);
  assert(await p.locator("#timeline").isHidden());
  await p.emulateMedia({reducedMotion:"no-preference"});
  await tap(p,"[data-act=forest]");
  assert.equal(await selected(),keys[1]);
  assert.equal(state(flight).head,initial.head);
  assert(await p.locator("#syncInfo").isHidden());
  console.log("OK  growth, pause, scrub, previous/next, reduced motion, restore and switch views ·",shots.size,"distinct frames · no writes");
  for(const width of [1440,393,320]){
    await p.setViewportSize({width,height:width===1440?900:852});await frames(p);
    for(const f of Object.values(initial.fruits)){
      await tap(p,'#marks [data-record=fruit][data-id="'+f.node+'"]');
      await compare(p,f.title);await close(p);
      assert.equal(await selected(),f.node);
    }
  }
  console.log("OK  pixel fruits open the associated evidence at 1440, 393 and 320 px");
  await p.setViewportSize({width:1380,height:850});
}
async function readable(p,s){
  assert.equal(await text(p,"#zoom span"),"100%");
  const boxes=await p.locator("#marks [data-node]").evaluateAll(list=>list.map(e=>{
    const small=e.querySelector("small"),strong=e.querySelector("strong"),tag=e.querySelector(".tag"),origin=e.querySelector(".origin");
    const card=e.getBoundingClientRect(),scale=card.width/e.offsetWidth;
    const shown=el=>{
      const r=el.getBoundingClientRect();
      return r.width>0&&r.height>0&&r.bottom<=card.bottom+1&&r.top>=card.top-1&&
        getComputedStyle(el).visibility!=="hidden"&&el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1;
    };
    return {id:e.dataset.node,brief:small?.innerText,title:strong?.innerText,label:tag?.innerText,
      fit:small&&strong&&tag&&shown(small)&&shown(strong)&&shown(tag)&&shown(origin),
      font:small&&parseFloat(getComputedStyle(small).fontSize)*scale};
  }));
  assert.equal(boxes.length,n(s.nodes));
  for(const a of boxes){
    const item=s.nodes[a.id];
    assert(a.label&&a.title===item.title&&a.brief,JSON.stringify(a));
    assert((item.summary||item.decision?.reason||item.question).replace(/\s+/g," ").startsWith(a.brief),JSON.stringify(a));
    assert(a.fit&&a.font>=13.99,JSON.stringify(a));
    if(s.config.example){
      assert.equal(a.brief,item.summary);
    }
  }
  const trunk=await p.locator('#marks .box[data-role=main]').evaluateAll(nodes=>nodes.map(el=>{
    const r=el.getBoundingClientRect();return {x:r.x,y:r.y};
  }));
  for(let i=1;i<trunk.length;i++)assert(trunk[i].x===trunk[0].x&&trunk[i].y>trunk[i-1].y);
  await selectedVisible(p);
}
async function controls(p){
  const issues=await p.evaluate(()=>{
    const rect=s=>document.querySelector(s).getBoundingClientRect(),out=[];
    for(const [a,b] of [[".switches","#drawer"],["#legend","#zoom"],["#project","nav"]]){
      const x=rect(a),y=rect(b);
      if(x.width&&y.width&&x.bottom>y.top&&y.bottom>x.top&&x.right>y.left+1)out.push(a+" overlaps "+b);
    }
    for(const item of document.querySelectorAll(".mast button,.switches button,#legend button,#zoom button,#drawer")){
      const r=item.getBoundingClientRect();
      if(!r.width)continue;
      if(r.left<0||r.right>innerWidth+1)out.push(item.dataset.act+" outside window");
    }
    if(document.documentElement.scrollWidth>innerWidth)out.push("horizontal overflow");
    return out;
  });
  assert.deepEqual(issues,[],"control layout at "+p.viewportSize().width+" px · "+issues.join(", "));
}
async function selectedVisible(p){
  const hit=await p.locator('#marks .box[aria-pressed=true]').evaluate(el=>{
    const r=el.getBoundingClientRect();
    return [r.left+10,r.right-10].every(x=>[r.top+8,r.bottom-8].every(y=>
      document.elementFromPoint(x,y)?.closest('.box')===el));
  });
  assert(hit,"selected card is not fully readable at "+p.viewportSize().width);
}
async function inspectReading(p,s){
  const ids=Object.values(s.nodes).filter(n=>!n.branch).map(n=>n.id);
  const selected=()=>p.locator("#marks .box[aria-pressed=true]").getAttribute("data-node");
  await tap(p,"#spine");
  assert.deepEqual(await p.locator("#marks .box").evaluateAll(a=>a.map(e=>e.dataset.node)),ids);
  await p.locator("#stage").press("Home");
  for(let i=0;i<ids.length;i++){
    if(i)await tap(p,"[data-act=next]");
    assert.equal(await selected(),ids[i]);await selectedVisible(p);
  }
  assert(await p.locator("[data-act=next]").isDisabled());
  await tap(p,"[data-act=prev]");
  assert.equal(await selected(),ids.at(-2));
  await tap(p,"#spine");
  assert.equal(await p.locator("#marks .box").count(),n(s.nodes));
  await tap(p,"[data-act=focus]");
  assert.equal(await selected(),s.focus);await selectedVisible(p);
  assert.equal(await text(p,"#zoom span"),"100%");
}
async function readColumn(p,expected){
  const window=p.viewportSize();
  await p.mouse.move(window.width/2,250);
  await p.mouse.wheel(0,-6000);await frames(p);
  const seen=new Set();
  for(let i=0;i<=expected;i++){
    const ids=await p.evaluate(()=>[...document.querySelectorAll("#marks .box")].filter(e=>{
      const a=e.getBoundingClientRect(),x=a.left+a.width*.5;
      return [a.top+2,a.bottom-2].every(y=>document.elementFromPoint(x,y)?.closest(".box")===e);
    }).map(e=>e.dataset.node));
    ids.forEach(id=>seen.add(id));
    if(seen.size===expected)break;
    await p.mouse.wheel(0,130);await frames(p);
  }
  assert.equal(seen.size,expected,"all summaries reachable from the reading column at "+window.width);
}
async function newProject(p){
  const dir=fs.mkdtempSync(path.join(tmp,"new project "));
  const question="How should we count blank lines?",idea="Check the trailing newline as well";
  cli(dir,"init","--title","Counting lines","--goal","Compare two ways of counting",
    "--limits","Synthetic text","--basis","UI test","--question",question,
    "--test","Compare line counts","--confirm-goal","G1");
  await p.goto(file(dir));
  const count=()=>p.locator("#marks .tree").count();
  assert.equal(await count(),1);
  const bare=await fingerprint(p);
  await tap(p,"#grow");
  await wait(p,"#play[aria-label=Replay]");
  assert.equal(await fingerprint(p),bare);
  await tap(p,"#play");
  await wait(p,'#play[aria-label="Pause growth"]');
  await wait(p,"#play[aria-label=Replay]");
  await tap(p,"[data-act=finish]");
  assert.equal(await fingerprint(p),bare);
  console.log("OK  uninterrupted playback, automatic stop, replay and return to the same sapling");
  await tap(p,"[data-act=abstract]");
  assert.equal(await text(p,"#marks small"),question);
  await tap(p,"[data-act=forest]");
  await tap(p,"#actions [data-act=bud]");
  await write(p,"text",idea);await submit(p);
  const saved=p.waitForEvent("download");
  await tap(p,"#syncInfo [data-act=export]");
  const input=path.join(dir,"export.json");
  await (await saved).saveAs(input);
  cli(dir,"import",input);
  await p.reload();
  assert.equal(await count(),1);
  await tap(p,"[data-record=bud]");await compare(p,idea);await close(p);
  const current=state(dir),[bud]=Object.values(current.buds);
  assert.equal(bud.text,idea);
  const proposal=path.join(dir,"proposal.json");
  fs.writeFileSync(proposal,JSON.stringify([
    {op:"node",id:"D1",branch:true,parents:["M1"],title:"Trailing newline",question:"Does it add a line?",summary:"Compare counts with and without a trailing newline"},
    {op:"tend",bud:bud.id,action:"grown",target:"D1",reason:"Isolate the trailing newline."}
  ]));
  cli(dir,"apply",proposal,"--base",current.head,"--dry-run");
  assert.equal(state(dir).head,current.head);
  cli(dir,"apply",proposal,"--base",current.head);
  cli(dir,"check");await p.reload();
  assert.equal(await count(),2);
  assert.equal(await p.locator("[data-record=bud]").count(),0);
  assert.notEqual(await fingerprint(p),bare);
  await tap(p,"[data-node=D1]");await tap(p,"[data-act=abstract]");
  assert.equal(await text(p,"[data-node=D1] small"),"Compare counts with and without a trailing newline");
  assert.equal(await text(p,"[data-node=M1] small"),question);
  await menu(p,"buds");await compare(p,idea);await close(p);
  console.log("OK  new project · question fallback, human bud export/import, dry run, new branch, original wording retained");
}
async function portableDemo(p){
  const demo=path.join(tmp,"shared.html"),copy=path.join(tmp,"demo copy");
  fs.copyFileSync(path.join(repo,"dist/research-tree-demo.html"),demo);
  execFileSync("python3",["-B",path.join(repo,"tools/demo.py"),"--out",copy]);
  const snapshot=state(copy);
  await p.goto(pathToFileURL(demo).href);
  await scope(p,copy);
  assert.equal(await p.locator("html").getAttribute("lang"),"en-US");
  await tap(p,"#project button");
  assert.equal(await p.locator(".project-link").count(),0);
  await close(p);
  await menu(p,"fruit");await compare(p,"A paired landing log");await compare(p,"floor texture");await close(p);
  for(const [width,height] of [[1440,900],[1024,768],[820,1180],[393,852],[390,844],[375,667],[360,800],[320,680]]){
    await p.setViewportSize({width,height});await frames(p);
    await controls(p);
    await tap(p,"[data-act=abstract]");await controls(p);
    await readable(p,snapshot);
    await tap(p,"#spine");await controls(p);
    await tap(p,"#spine");await tap(p,"[data-act=forest]");
  }
  const idea="Change the paper weight";
  await tap(p,"#actions [data-act=bud]");
  await write(p,"text",idea);await submit(p);
  const saving=p.waitForEvent("download");
  await tap(p,"#syncInfo [data-act=export]");
  const exportFile=path.join(tmp,"demo.json");
  await (await saving).saveAs(exportFile);
  cli(copy,"import",exportFile,"--dry-run");
  assert.equal(state(copy).head,snapshot.head);
  cli(copy,"import",exportFile);
  assert.equal(Object.values(state(copy).buds).at(-1).text,idea);
  cli(copy,"check");
  // The next fixture shares the demo ID. Some browsers share storage across file URLs.
  await p.evaluate(id=>localStorage.removeItem('rt.v2.'+id+'.draft'),snapshot.config.project);
  await p.setViewportSize({width:1380,height:850});
  console.log("OK  standalone demo, responsive controls and a real exported draft imported into a new copy");
}
async function exercise(context,errors,home){
  const page=await context.newPage();
  await portableDemo(page);
  for(const dir of [tmp,flight]){
    await page.goto(file(dir));
    await scope(page,dir);
    await tap(page,'[data-act=abstract]');
    await readable(page,state(dir));
    await page.setViewportSize({width:320,height:680});await frames(page);
    await readable(page,state(dir));await controls(page);
    await page.setViewportSize({width:1380,height:850});await frames(page);
    await tap(page,'[data-act=forest]');
    await tap(page,'#project button');
    assert.equal(await page.locator('.project-link').count(),2);
    await close(page);
    for(const area of ['goals','reviews','metrics','buds','fruit','sync']){
      await menu(page,area);await wait(page,'#sheet');await close(page);
    }
    console.log('OK  independent catalog, tree, evidence panels and focus ·',state(dir).config.title,n(state(dir).nodes));
  }
  await page.setViewportSize({width:1440,height:900});
  await page.goto(file(tmp));
  const sample=state(tmp);
  await tap(page,"[data-act=abstract]");
  await readable(page,sample);
  await readColumn(page,n(sample.nodes));
  console.log("OK  long synthetic roadmap at 1440 x 900");
  await newProject(page);
  await playback(page);
  await page.goto(file(tmp));
  await tap(page,'#project button');
  await page.getByRole('link',{name:'Paper flight lab'}).click();
  await page.waitForURL(file(flight));
  await tap(page,'#panel-head [data-act=list]');
  await page.locator('#search').fill('first throw advantage');
  assert.equal(await page.locator('#results button').count(),1);
  await page.locator('#search').press('Enter');
  assert.equal(await page.locator('[data-node][aria-pressed=true]').getAttribute('data-node'),'D3');
  await tap(page,'[data-act=fit]');
  await tap(page,'[data-node=M2]');
  assert.equal(await text(page,'#detail h1'),state(flight).nodes.M2.title);
  assert(await page.locator('[data-node=M1]').evaluate(t=>t.classList.contains('on-path')));
  await tap(page,'[data-act=trace]');
  assert.equal(await page.locator('.on-path').count(),0);
  await tap(page,'[data-act=trace]');
  await tap(page,'#legend [data-act=seeds]');
  await compare(page,'floor texture');await close(page);
  await tap(page,'[data-act=abstract]');
  assert.equal(await page.locator('[data-node][aria-pressed=true]').getAttribute('data-node'),'M2');
  await tap(page,'[data-act=fit]');
  await tap(page,'[data-node=D1]');
  await selectedVisible(page);
  assert.equal(await text(page,"#zoom span"),"100%");
  await tap(page,'#spine');
  assert.equal(await page.locator('#marks .box[aria-pressed=true]').getAttribute('data-node'),'M2');
  await tap(page,'#spine');
  assert.equal(await page.locator('#marks .box[aria-pressed=true]').getAttribute('data-node'),'D1');
  await selectedVisible(page);
  await tap(page,'[data-act=forest]');
  assert.equal(await page.locator('[data-node][aria-pressed=true]').getAttribute('data-node'),'D1');
  await tap(page,'#detail [data-act=evidence]');
  await tap(page,'details summary');
  await wait(page,'details pre');
  await close(page);
  await tap(page,'[data-act=in]');
  await tap(page,'[data-act=out]');
  await tap(page,'[data-act=focus]');
  await tap(page,'[data-act=fit]');
  await tap(page,'#drawer');assert(await page.locator('#panel').isHidden());
  await tap(page,'#drawer');await wait(page,'#panel');
  console.log('OK  synchronized forest and graph selections, document preview, zoom, focus and drawer');
  const count=n(state(flight).nodes);
  for(const [w,h] of [[1440,900],[1280,720],[1024,768],[820,1180],[768,1024],[393,852],[360,800],[320,680]]){
    await assertLayout(page,w,h);
    await controls(page);
    await tap(page,'[data-act=abstract]');
    await controls(page);
    await readable(page,state(flight));
    await inspectReading(page,state(flight));
    if(w<590||w===1440)await readColumn(page,count);
    assert.equal(await text(page,"#zoom span"),"100%");
    await tap(page,'[data-act=fit]');
    assert.equal(await page.locator('#marks .box small:visible').count(),count);
    await assertLayout(page,w,h);
    await tap(page,'[data-act=forest]');
    console.log('OK  100% reader, ordered trunk navigation, all summaries and explicit full overview ·',w,h);
  }
  await tap(page,'[data-node=M3]');
  const before=state(flight);
  const raw='</script><script>window.injected=1</script> · What about wind?';
  await tap(page,'#actions [data-act=bud]');
  await write(page,'text',raw);await submit(page);
  await wait(page,'#syncInfo [data-act=export]');
  await page.reload();await menu(page,'buds');
  await compare(page,raw);await close(page);
  await tap(page,'#marks [data-record=bud][data-id=M3]');
  await compare(page,raw);await close(page);
  await grow(page,'Offline');
  await tap(page,'#marks [data-record=seed][data-id=D1]');
  await compare(page,'Offline · Does the launch height matter');await close(page);
  console.log('OK  interactive bud and seed sprites, including escaped raw input');
  assert.equal(state(flight).revision,before.revision);
  const d=page.waitForEvent('download');
  await tap(page,'#syncInfo [data-act=export]');
  const download=await d,patchFile=path.join(tmp,'patch.json');
  await download.saveAs(patchFile);
  const packet=JSON.parse(fs.readFileSync(patchFile,'utf8'));
  assert.deepEqual(packet.events.map(x=>x.op),['bud','fruit','seed']);
  assert.equal(packet.events[1].review,'R1');
  cli(flight,'import',patchFile,'--dry-run');
  assert.equal(state(flight).revision,before.revision);
  cli(flight,'import',patchFile);
  cli(flight,'import',patchFile);
  assert.equal(state(flight).revision,before.revision+1);
  await page.reload();
  assert(await page.locator('#syncInfo').isHidden());
  await menu(page,'buds');await compare(page,raw);await close(page);
  assert.equal(await page.evaluate(()=>window.injected),undefined);
  console.log('OK  mobile draft, reload, export, dry run and idempotent import of bud + fruit + seed');
  const storageKey='rt.v2.'+before.config.project+'.draft';
  const damaged='[{"op":"fruit","id":"F0123456789abcdef","node":"M3"}]';
  await page.evaluate(([key,value])=>localStorage.setItem(key,value),[storageKey,damaged]);
  await page.reload();
  await tap(page,'#syncInfo [data-act=sync]');
  const copy=page.waitForEvent('download');
  await tap(page,'[data-act=backup]');
  const downloaded=await copy;
  assert.equal(fs.readFileSync(await downloaded.path(),'utf8'),damaged);
  await tap(page,'[data-act=discard]');
  await Promise.all([page.waitForEvent('load'),tap(page,'[data-act=clearDraft]')]);
  assert(await page.locator('#syncInfo').isHidden());
  console.log('OK  review selection, node search, localized route highlight and damaged draft recovery');
  await page.setViewportSize({width:1320,height:820});
  await page.goto(home);
  await scope(page,tmp,true);
  await tap(page,'#project button');
  await page.getByRole('link',{name:'Paper flight lab'}).click();
  const url=home+'examples/paper-flight/';
  await page.waitForURL(url);
  const peer=await context.newPage();
  await peer.goto(url);
  const a=state(flight),other=state(tmp);
  await tap(page,'#actions [data-act=bud]');
  await write(page,'text','First local bud');await submit(page);
  await page.locator('#editor').waitFor({state:'hidden'});
  assert.equal(state(flight).revision,a.revision+1);
  await tap(peer,'#actions [data-act=bud]');
  await write(peer,'text','Second local bud');await submit(peer);
  await wait(peer,'#issue');
  assert.match(await text(peer,'#issue'),/updated/);
  assert.equal(await peer.locator('[name=text]').inputValue(),'Second local bud');
  await submit(peer);await peer.locator('#editor').waitFor({state:'hidden'});
  await grow(peer,'Local');
  const b=state(flight);
  assert.equal(b.revision,a.revision+4);
  assert.equal(n(b.buds),n(a.buds)+2);
  assert.equal(n(b.fruits),n(a.fruits)+1);
  assert.equal(n(b.seeds),n(a.seeds)+1);
  assert.equal(Object.values(b.fruits).at(-1).node,'D1');
  assert.equal(Object.values(b.fruits).at(-1).review,Object.values(b.reviews).at(-1).id);
  assert.equal(Object.values(b.seeds).at(-1).fruit,Object.values(b.fruits).at(-1).id);
  assert.equal(state(tmp).head,other.head);
  cli(flight,'check');
  console.log('OK  HTTP direct save, stale edit recovery and project isolation');
  assert.equal((await context.request.get(home+'roadmap/tree.md')).status(),404);
  assert.equal((await context.request.post(url,{data:packet})).status(),403);
  assert.equal((await context.request.get(url,{headers:{Host:'example.invalid'}})).status(),403);
  const token=await peer.evaluate(()=>JSON.parse(document.querySelector('#payload').textContent).web.token);
  const headers={'Origin':new URL(home).origin,'X-Tree-Token':token};
  const post=data=>context.request.post(url,{headers,data});
  assert.equal((await post({...packet,project:other.config.project,base:b.head})).status(),400);
  assert.equal((await post({...packet,base:b.head,events:[{op:'flag',evidence:'E1',reason:'Browser cannot write this record'}]})).status(),400);
  assert.equal(state(flight).head,b.head);
  console.log('OK  loopback request guards, gallery isolation and write operation limits');
  const src=path.join(flight,'flights.csv');
  fs.appendFileSync(src,'changed');
  await page.reload();
  await tap(page,'#syncInfo [data-act=risks]');
  await compare(page,'File contents changed');await compare(page,'Local landing comparison');
  await close(page);
  await menu(page,'fruit');
  assert.equal(await page.locator('.warm').first().locator('[data-act=seed]').count(),0);
  await close(page);
  assert.deepEqual(errors,[]);
  console.log('OK  invalid evidence affects linked fruits and seeds, no page errors');
}
(async()=>{
  let browser,child;
  try{
    // Exercise the gallery without collecting any projects from the checkout.
    cli(tmp,'init','--title','Layout test','--goal','Read a long graph',
      '--limits','Synthetic nodes','--basis','UI test','--question','Can each card be read?',
      '--test','Scroll to the last card','--confirm-goal','G1');
    const nodes=Array.from({length:18},(_,i)=>({
      op:'node',id:'M'+(i+2),parents:['M'+(i+1)],title:'Step '+(i+2),
      question:'Is step '+(i+2)+' visible?',summary:'Check card '+(i+2)+' at reading size.'
    }));
    const input=path.join(tmp,'nodes.json');
    fs.writeFileSync(input,JSON.stringify(nodes));
    cli(tmp,'apply',input);
    execFileSync('python3',['-B',path.join(repo,'tools/demo.py'),'--out',flight]);
    for(const root of [tmp,flight]){
      const prefix=root===tmp?'../':'../../../';
      const links=[{name:'Layout test',url:prefix+'roadmap/index.html'},
        {name:'Paper flight lab',url:prefix+'examples/paper-flight/roadmap/index.html'}];
      fs.writeFileSync(path.join(root,'roadmap','examples.json'),JSON.stringify(links));
      cli(root,'build');
      cli(root,'check');
    }
    child=spawn('python3',['-B',runner,'--project',tmp,'serve','--examples'],{stdio:['ignore','pipe','inherit']});
    const reader=createInterface({input:child.stdout});
    const [home]=await Promise.race([once(reader,'line'),once(child,'exit').then(()=>{throw Error('server exited')})]);
    assert.match(home,/^http:\/\/127\.0\.0\.1:\d+\/$/);
    const app=await launch();
    browser=app.browser;app.context.setDefaultTimeout(4900);
    await exercise(app.context,app.errors,home);
  }finally{
    if(child&&child.exitCode===null){child.kill('SIGTERM');await once(child,'exit')}
    if(browser)await browser.close();
    fs.rmSync(tmp,{recursive:true,force:true});
  }
})().catch(e=>{console.error(e);process.exitCode=1});
