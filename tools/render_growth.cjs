"use strict";
// Render a label-free animation with the exact pixel renderer used by the
// viewer. Only the optional documentation export needs Node and ffmpeg.
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {spawn}=require("node:child_process"),{once}=require("node:events");
global.Growth=require("../research-tree/assets/growth.js");
const Landscape=require("../research-tree/assets/landscape.js");
const [dir,dest=dir?".build/growth.gif":"docs/paper-flight-growth.gif"]=process.argv.slice(2);

async function main(){
  const input=dir?path.join(dir,"roadmap","index.html"):"dist/research-tree-demo.html";
  const html=fs.readFileSync(input,"utf8");
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  const json=html.match(/<script type="application\/json" id="payload">([\s\S]+?)<\/script>/);
  if(!json)throw Error("Build the project's offline page first.");
  const {tree}=JSON.parse(json[1]);
  const map=Growth.layout(tree.nodes,896,736),scene=Landscape.create(tree,map);
  const {w,h}=scene.base;
  const fps=15,hold=fps*2;
  const steps=Growth.clamp(Math.round(165/map.all.length),6,20);
  const total=steps*map.all.length;
  const args=["-nostdin","-v","error","-y","-f","rawvideo","-pixel_format",os.endianness()==="LE"?"rgba":"abgr",
    "-video_size",w+"x"+h,"-framerate",String(fps),"-i","pipe:0",
    "-filter_complex","split[a][b];[a]palettegen=stats_mode=full:reserve_transparent=1[p];"+
      "[b]scale=iw*2:ih*2:flags=neighbor[big];[big][p]paletteuse=dither=none:diff_mode=rectangle",
    "-loop","0",dest];
  const ff=spawn("ffmpeg",args,{stdio:["pipe","inherit","inherit"]});
  const done=once(ff,"close");
  let frame;
  for(let i=-4;i<=total+hold;i++){
    if(!frame||i>=0&&i<=total){
      const raw=Landscape.render(scene,Math.max(0,i/steps));
      frame=Buffer.from(raw.data.buffer);
    }
    if(!ff.stdin.write(frame))await once(ff.stdin,"drain");
  }
  ff.stdin.end();
  const [code]=await done;
  if(code)throw Error("ffmpeg exited with "+code);
  console.log(tree.config.title,"·",map.all.length,"nodes ·",fs.statSync(dest).size,"bytes ·",dest);
}
main().catch(e=>{console.error(e);process.exitCode=1});
