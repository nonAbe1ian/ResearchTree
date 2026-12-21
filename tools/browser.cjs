const path=require('node:path'),fs=require('node:fs'),url=require('node:url');
const runtime=path.join(process.env.HOME || '', '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/');
function load(name){
  try{return require(name)}catch{return require(path.join(runtime,name))}
}
async function launch(){
  const {chromium}=load('playwright');
  const edge='/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge';
  const executablePath=process.env.BROWSER_PATH || (fs.existsSync(edge)?edge:undefined);
  const browser=await chromium.launch({executablePath,headless:true,args:['--disable-background-networking','--no-first-run','--disable-sync','--disable-component-update']});
  const context=await browser.newContext({viewport:{width:1380,height:850},locale:'en-US',acceptDownloads:true});
  const errors=[];
  context.on('page',p=>p.on("pageerror",e=>errors.push(String(e))));
  await context.route(/^https?:/,r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
  return {browser,context,errors};
}
module.exports={launch,load};
async function screenshots(page){
  const root=path.resolve(__dirname,'..');
  const demo=url.pathToFileURL(path.join(root,'dist/research-tree-demo.html')).href;
  const save=name=>page.screenshot({path:path.join(root,'docs','paper-flight-'+name+'.png'),animations:'disabled'});
  for(const [width,height,suffix] of [[1440,900,''],[393,852,'-phone']]){
    await page.setViewportSize({width,height});
    await page.goto(demo);
    await page.locator('[data-node=M3]').click();
    await page.mouse.move(0,0);
    await save('tree'+suffix);
    await page.locator('[data-act=abstract]').click();
    await page.mouse.move(0,0);
    await save('roadmap'+suffix);
  }
}
if(require.main===module)(async()=>{
  const {browser,context,errors}=await launch();
  try{
    const page=await context.newPage();
    if(process.argv[2]==='--docs'){
      await screenshots(page);
      if(errors.length)throw Error(errors.join('\n'));
      return;
    }
    const [dir='examples/paper-flight',width='1380',height='850',mode='forest',name='preview']=process.argv.slice(2);
    await page.setViewportSize({width:+width,height:+height});
    await page.goto(url.pathToFileURL(path.resolve(dir,'roadmap/index.html')).href);
    if(mode==='route')await page.locator('[data-act=abstract]').click({timeout:3000});
    if(mode==='fit'){await page.locator('[data-act=abstract]').click();await page.locator('[data-act=fit]').click()}
    if(mode==='full')await page.locator('#drawer').click();
    if(mode==='plain')await page.locator('[data-act=trace]').click();
    if(mode==='fruit')await page.locator('nav [data-act=fruit]').click();
    if(mode==='review')await page.locator('nav [data-act=reviews]').click();
    fs.mkdirSync('.build',{recursive:true});
    await page.screenshot({path:'.build/'+name+'.png',animations:'disabled'});
    console.log(await page.title(),await page.locator('[data-node]').count(),errors);
    if(errors.length)process.exitCode=1;
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
