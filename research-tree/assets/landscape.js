"use strict";
// A tiny indexed-paint style renderer. All colour, including the sky and the
// island, comes from local drawing rules. No external assets are sampled.
const Landscape = (() => {
  const {rng,hash,point,clamp,mix,dist}=Growth;
  const {sin,cos,abs,round,floor,sqrt,PI}=Math, TAU=PI*2;
  const rgb=(r,g,b)=>(255<<24)|(b<<16)|(g<<8)|r;
  const col=hex=>rgb(parseInt(hex.slice(0,2),16),parseInt(hex.slice(2,4),16),parseInt(hex.slice(4,6),16));
  const pal=s=>s.split(" ").map(col);
  const blend=(a,b,f)=>rgb(
    round(mix(a&255,b&255,f)),round(mix((a>>8)&255,(b>>8)&255,f)),round(mix((a>>16)&255,(b>>16)&255,f))
  );
  class Pixels {
    constructor(w,h,data){
      this.w=w;this.h=h;this.data=data?data.slice():new Uint32Array(w*h);
    }
    at(x,y){return this.data[round(y)*this.w+round(x)]}
    dot(x,y,c){
      x=round(x);y=round(y);
      if(x>=0&&x<this.w&&y>=0&&y<this.h)this.data[y*this.w+x]=c;
    }
    bar(x,y,length,c){
      const x0=Math.max(0,round(x)),x1=Math.min(this.w,round(x+length));
      y=round(y);
      if(y>=0&&y<this.h&&x0<x1)this.data.fill(c,y*this.w+x0,y*this.w+x1);
    }
    rect(x,y,w,h,c){for(let j=0;j<round(h);j++)this.bar(x,y+j,w,c)}
    oval(x,y,rx,ry,c){
      if(rx<.4||ry<.4)return;
      const i0=Math.max(0,round(y-ry)),i1=Math.min(this.h-1,round(y+ry));
      for(let j=i0;j<=i1;j++){
        const w=rx*sqrt(Math.max(0,1-((j-y)/ry)**2));
        this.bar(x-w,j,2*w+1,c);
      }
    }
    line(x,y,b,d,c,width=1){
      const n=Math.ceil(Math.max(abs(x-b),abs(y-d)))||1;
      for(let i=0;i<=n;i++){
        const px=mix(x,b,i/n),py=mix(y,d,i/n);
        if(width<1.4)this.dot(px,py,c);else this.oval(px,py,width/2,width/2,c);
      }
    }
    polygon(points,c){
      let low=Infinity,high=-Infinity;
      for(const a of points){low=Math.min(low,a[1]);high=Math.max(high,a[1])}
      for(let y=Math.max(0,Math.ceil(low));y<=Math.min(high,this.h-1);y++){
        const xs=[];
        for(let i=0;i<points.length;i++){
          const a=points[i],b=points[(i+1)%points.length];
          if((a[1]<=y&&b[1]>y)||(a[1]>y&&b[1]<=y))
            xs.push(mix(a[0],b[0],(y-a[1])/(b[1]-a[1])));
        }
        xs.sort((a,b)=>a-b);
        for(let i=1;i<xs.length;i+=2)this.bar(xs[i-1],y,xs[i]-xs[i-1]+1,c);
      }
    }
    sprite(rows,x,y,inks,z=1){
      x=round(x);y=round(y);
      for(let j=0;j<rows.length;j++)for(let i=0;i<rows[j].length;i++){
        const k=rows[j][i];
        if(k!==".")this.rect(x+i*z,y+j*z,z,z,inks[Number(k)]);
      }
    }
    blit(ctx){
      const bytes=ctx.createImageData(this.w,this.h);
      bytes.data.set(new Uint8ClampedArray(this.data.buffer));
      ctx.putImageData(bytes,0,0);
    }
  }

  // Backdrop trees are distant, low-contrast silhouettes, with a canopy of
  // old trees at the edges framing the only interactive specimen.
  function pine(g,x,y,h,c,rand){
    const width=h*(.12+rand()*.1);
    g.line(x,y-h,x,y,c,Math.max(1,h*.031));
    for(let j=1;j<=9;j++){
      const yy=y-h+j*.092*h,d=width*(.22+j/12);
      for(const sign of [-1,1]){
        const xx=x+sign*d*(.64+rand()*.54);
        g.polygon([[x,yy-h*.125],[xx,yy+h*.045],[mix(x,xx,.4),yy+h*.018],
                   [mix(x,xx,.68),yy+h*.094],[x,yy+h*.031]],c);
        if(h>29)g.line(xx,yy+h*.043,xx+sign*(h*.02),yy+h*.05,c);
      }
    }
  }

  function bower(g,x,y,r,colors,rand){
    const [deep,shade,sun]=colors;
    for(let i=0;i<15;i++){
      const a=rand()*TAU,xx=x+r*cos(a)*.76,yy=y+r*sin(a)*.45,R=(.28+rand()*.42)*r;
      g.oval(xx,yy,R,R*.73,deep);
      g.oval(xx-1,yy-2,R*.94,R*.68,shade);
      if(sin(a)<.1)g.oval(xx-1,yy-R*.28-1,R*.82,R*.48,sun);
    }
    for(let i=0;i<r*3;i++){
      const a=TAU*rand(),R=r*(1+rand()*.34);
      g.bar(x+R*cos(a),y+R*sin(a)*.7,1+3*rand(),rand()<.67?shade:deep);
    }
  }

  function sky(g,horizon,rand){
    const {w,h}=g,sx=w*.225,sy=h*.232;
    const [zen,mid,low,glow,cloud,cream,white]=pal("58adca 9fe2df fff0b5 ffe998 fff8ce ffffdf fffff4");
    for(let y=0;y<horizon;y++){
      const v=y/horizon;
      const c=v<.64?blend(zen,mid,v/.64):blend(mid,low,(v-.64)/.36);
      for(let x=0;x<w;x++){
        const r=Math.hypot(x-sx,y-sy);
        g.data[y*w+x]=blend(c,glow,Math.max(0,.8-r/(w*.33))**2);
      }
    }
    for(let i=0;i<10;i++){
      const x=w*rand(),y=h*(.07+rand()*.31),r=(.022+rand()*.042)*w;
      const c=blend(g.at(x,y),cloud,.79);
      for(let j=0;j<9;j++){
        const off=rand()*2-1,z=(1-.6*abs(off))*(.12+rand()*.46)*r;
        g.oval(x+off*r,y-z*.22,z*1.4,z,c);
      }
      g.bar(x-r*1.63,y+r*.12,3.5*r,c);
      for(let j=0;j<5;j++)g.bar(x+rand()*r*3-r,y+rand()*r*.42,r*rand(),c);
    }
    for(let i=4;i>=1;i--){
      const radius=(i===1?.048:.042+i*.021)*h;
      g.oval(sx,sy,radius,radius,i===1?white:blend(g.at(sx+radius,sy),cream,.32));
    }
    // Rolling ridges and fir bands, staggered to leave pale gaps for light.
    const ranges=pal("a2cdca 7db8b6 60a29d 478e86");
    for(let i=0;i<4;i++){
      const c=ranges[i],phase=rand()*TAU;
      const at=x=>h*(.405+i*.061+.042*sin(x/w*7.1+phase)+.031*sin(x/w*15+phase*2)
               +.009*sin(x*.17+phase)-.085*Math.pow(abs(x/w-.5)*2,2));
      for(let x=0;x<w;x++)g.rect(x,at(x),1,horizon-at(x)+2,c);
      for(let x=-3;x<w+3;x+=2+rand()*(i+2)){
        const y=at(x);
        pine(g,x,y+2,h*(.018+rand()*.023)*(i+.8),c,rand);
      }
    }
    for(const side of [-1,1]){
      for(let j=0;j<22;j++){
        const f=rand(),x=w*(side<0?f*.31:1-f*.31);
        const c=blend(col("22575d"),col("3e8982"),.14+f*.77);
        pine(g,x,horizon-1,h*(.05+(.30-.22*f)*rand()),c,rand);
      }
    }
    const [dark,shore,tuft,reeds]=pal("245d60 328678 6bb373 b1d671");
    // Forest floor on the far shore.
    for(let x=0;x<w;x++){
      const y=horizon-3-3*sin(x*.04)-rand()*2;
      g.rect(x,y,w>500?2:1,horizon+1-y,dark);
      g.bar(x,y,3,shore);
      if(rand()<.43)g.bar(x,y-1,2+rand()*3,tuft);
      if(rand()<.18)g.dot(x,y-2,reeds);
    }
  }

  function woodland(g,horizon,rand){
    const {w,h}=g;
    const leaves=[pal("103f47 16554d 246553"),pal("13464b 1d6151 327b55"),
                  pal("256150 3b8259 68a55c"),pal("438658 72a959 99c15a")];
    for(const side of [-1,1]){
      const edge=side<0?0:w;
      for(let i=0;i<8;i++){
        const x=edge-side*w*rand()*.24,wide=w*(.007+rand()*.022);
        const end=x+w*(rand()-.5)*.11,cc=blend(col("164954"),col("397c71"),rand()*.7);
        g.polygon([[end-wide,0],[end+wide,0],[x+wide,horizon],[x-wide,horizon]],cc);
        for(let k=0;k<6;k++){
          const u=.2+rand()*.58,y=horizon*u,xx=mix(end,x,u);
          const tip=xx+(rand()-.5)*w*.2;
          g.line(xx,y,tip,y-h*.11,cc,wide*.6);
          bower(g,tip,y-h*.127,w*(.026+.024*rand()),leaves[1],rand);
        }
      }
      const bark=pal("102e3a 163b42 214a47 326253");
      for(let i=0;i<2;i++){
        const a=edge-side*w*(i?.04:.115),b=a+w*(i?-.075:.054)*side;
        const start=horizon+h*.036;
        const half=w*(i?.039:.019);
        for(let k=0;k<4;k++){
          const f=1-k*.15;
          g.polygon([[a+side*half,start],[b+side*half*.6,0],[b-side*half*(2*f-1.2),0],
                     [mix(a,b,.36)-side*half*(1.4*f-.5),start*.64],[a-side*half*(1.75*f-.62),start]],bark[3-k]);
        }
        for(let k=0;k<5;k++){
          const yy=start*(.14+rand()*.56),xx=mix(b,a,yy/start);
          const end=xx+(rand()-.7)*w*.21*side;
          g.polygon([[xx,yy+half],[end,yy-h*.15],[xx,yy-half*.52]],bark[1]);
          bower(g,end,yy-h*.14,w*(.038+rand()*.038),leaves[k%3],rand);
        }
      }
      for(let i=0;i<27;i++){
        const u=rand(),x=edge-side*u*w*.255,rad=w*(.027+rand()*.035);
        const y=horizon-7+rand()*14;
        bower(g,x,y,rad,leaves[1+(i%2)],rand);
      }
      // Hanging fine leaves and vines.
      for(let i=0;i<22;i++){
        const f=rand(),x=edge-side*w*(.04+f*.28),end=h*(.08+(.33-.31*f)*rand());
        for(let j=0;j<end;j++){
          const a=x+sin(j*.094)*1.3;
          g.dot(a,j,leaves[0][1]);
          if(j%5===0&&rand()<.88){
            const dir=rand()<.5?-1:1;
            g.oval(a+dir*1.7,j+1,1.45,2.3,leaves[1+round(rand())][1]);
          }
        }
      }
      for(let i=0;i<35;i++){
        const f=rand(),x=edge-side*w*f*.41,y=h*(.08-f*.17+rand()*.075);
        bower(g,x,y,w*(.032+rand()*.052),leaves[i<9?2:i<23?1:0],rand);
      }
    }
    // Dappled mist behind the specimen.
    const warm=col("fff3af"),cool=col("b5e6cb");
    for(let y=0;y<horizon;y++)for(let x=0;x<w;x++){
      const t=x/w-.22-y/h*.48;
      const v=clamp(1-y/horizon,0,1);
      const shafts=(t>-.11&&t<-.084?.16:0)+(t>-.077&&t<-.068?.13:0)+
        (t>-.054&&t<.018?.23:0)+(t>.04&&t<.078?.11:0)+(t>.088&&t<.096?.1:0);
      const f=.28*(1-v)*Math.max(0,1-abs(x/w-.5)*2.15)+.15*(1-v);
      const amber=shafts*clamp(v*1.7,0,1)+.19*Math.max(0,1-abs(t)*3.1);
      const ix=y*w+x;
      g.data[ix]=blend(blend(g.data[ix],cool,f),warm,amber);
    }
  }

  function water(g,horizon,rand){
    const {w,h}=g;
    const [top,low,white,dark,teal,sun]=pal("65c9bb 125368 c5ffe3 174856 41a79b fff6be");
    for(let y=horizon;y<h;y++){
      const t=(y-horizon)/(h-horizon);
      const c=blend(top,low,t);
      let ofs=0;
      for(let x=0;x<w;x++){
        if(rand()<.12)ofs=round((rand()-.5)*(9+t*37));
        const sx=clamp(x+ofs,0,w-1),sy=clamp(horizon-2-round((y-horizon)*1.26+ofs*.5),0,horizon-1);
        const reflected=g.data[sy*w+sx], bank=clamp(abs(x/w-.5)*2.2,0,1);
        const glaze=blend(c,reflected,.28+.14*bank);
        g.data[y*w+x]=blend(glaze,dark,bank**3*.56);
      }
    }
    for(let i=0;i<w*3.25;i++){
      const x=rand()*w,y=horizon+rand()*(h-horizon),v=(y-horizon)/(h-horizon);
      const lit=abs(x/w-.34)*1.8<rand()*.29;
      const base=g.at(x,Math.min(y,h-1)),length=(.6+rand()**3*17)*(v*.7+.62);
      const c=blend(base,lit?(rand()<.39?sun:white):(rand()<.47?teal:white),lit?.43+rand()*.48:rand()*.38);
      g.bar(x,y,length,c);
      if(lit&&rand()<.27)g.bar(x+1,y-1,length*.55,c);
    }
  }

  const stones=pal("173842 254653 476565 72867b a3b192 d5d6a3");
  const greens=pal("113c42 165546 317349 569747 84b73f b1d344 d0e763 f7ed8b");
  const flowers=pal("f9f6bb ffffee ffc84e ec7844 fbaf6d c2b3ff");
  function rock(g,x,y,r,rand,bright=0){
    const left=x-r*.6,top=y-r*(.52+rand()*.26),right=x+r*.8;
    g.polygon([[x-r,y],[left-1,top+2],[x,top-1],[right,top+1],[x+r,y-1],[x+.3*r,y+.28*r],[x-r*.56,y+.2*r]],stones[0]);
    g.polygon([[x-r+1,y-1],[left,top+1],[x,top],[right,top+2],[x+r-1,y-1],[x,y+r*.16]],stones[1+bright]);
    g.polygon([[x-r+1,y-1],[left,top+2],[x+.3*r,top],[x,y-1]],stones[2+bright]);
    g.polygon([[left,top+2],[x,top],[right,top+2],[x+.23*r,top+r*.3]],stones[3+bright]);
    g.bar(left,top+1,r*.54,stones[4+bright]);
    if(r>6&&rand()<.8){
      g.bar(left-2,top+1,r*.68,greens[3]);
      g.bar(left,top,r*.52,greens[5]);
    }
  }
  function grass(g,x,y,size,k,rand){
    for(let j=-1;j<=1;j++){
      const h=size*(.45+rand()*.66);
      g.line(x,y,x+j*h*.65,y-h,greens[k+round(rand())]);
      if(size>6)g.line(x+j,y,x+j*h*.7,y-h*.8,greens[k]);
    }
  }
  function flower(g,x,y,k,rand){
    const height=3+rand()*5,c=flowers[k];
    g.line(x,y,x-1,y-height,greens[1]);
    g.bar(x,y-2,2,greens[4]);
    g.bar(x-2,y-height,3,c);g.dot(x-1,y-height-1,c);
    g.dot(x-1,y-height+1,flowers[2]);
    if(k===1)g.dot(x-2,y-height-1,flowers[0]);
  }
  function fern(g,x,y,z,rand,lit){
    for(let j=-2;j<=2;j++){
      const h=z*(.65+rand()*.52),dx=h*j*.61;
      for(let i=0;i<9;i++){
        const u=i/8,xx=x+dx*u,yy=y-h*(Math.sin(1.7*u)-u*.18*abs(j));
        g.line(x+dx*(i-1)/8,y-h*(Math.sin(1.7*(i-1)/8)-(i-1)/8*.18*abs(j)),xx,yy,greens[lit+1]);
        const s=(1-u)*z*.31+1;
        g.line(xx,yy,xx-s,yy-2,greens[lit+(i>6?2:1)]);
        g.line(xx,yy,xx+s,yy-2,greens[lit+(i>5?1:0)]);
      }
    }
  }
  function island(g,cx,cy,wide,rand) {
    const radius=wide,height=radius*.179,deep=radius*.105;
    const water=pal("11394b 185064 256876 6bc6ae b1eab6");
    g.oval(cx+2,cy+deep+5,radius*1.08,height*1.08,water[1]);
    g.oval(cx,cy+deep+2,radius*1.05,height,water[0]);
    for(let j=0;j<radius*1.5;j++){
      const a=rand()*PI,x=cx+cos(a)*(radius+rand()*17-3),y=cy+deep+sin(a)*(height+rand()*13);
      g.bar(x,y,rand()*12,water[round(rand()*3)]);
    }
    // A broken ring of stone and turf with a moss fringe.
    const rockface=pal("16343b 25434b 365057 5d665b 828563 9c9f69");
    for(let x=-radius;x<=radius;x++){
      const u=x/radius,y=cy+height*sqrt(Math.max(0,1-u*u))*.86;
      const offset=1.8*sin(x*.072)+1.3*sin(x*.18+3);
      const length=deep*(.94+.16*sin(x*.18))+rand()*2;
      const k=floor(1.6+sin(x*.25)+rand()*.82);
      g.rect(cx+x,cy+offset,1,y-cy+length+1,rockface[0]);
      g.rect(cx+x,cy+offset,1,y-cy+length*.92,rockface[k]);
      g.rect(cx+x,y-2+offset,1,2+rand()*deep*.59,greens[k?2:1]);
    }
    for(let i=0;i<90;i++){
      const a=rand()*PI,x=cx+cos(a)*radius*(.91+rand()*.15);
      const y=cy+(height*.98+rand()*6)*sin(a)+deep*(.38+rand()*.48);
      rock(g,x,y,2+rand()**2*radius*.078,rand,round(rand()*.72));
      if(rand()<.55)g.bar(x-3,y+3,3+rand()*10,water[3]);
    }
    for(let j=0;j<4;j++)g.oval(cx,cy+4-j*2,radius-j*2,height*(.95-.045*j),greens[j+1]);
    for(let y=-height;y<=height;y++){
      const spread=radius*sqrt(1-(y/height)**2);
      for(let x=-spread;x<spread;x+=1+rand()*2.4){
        const v=sin(.18*x+y*.17)*.46+cos(.08*x)*.32+rand();
        const lit=x<0||y<-height*.38;
        const k=clamp(floor((lit?4.7:3.7)+v),2,6);
        g.bar(cx+x,cy+y,1+rand()*5,greens[k]);
        if(rand()>.78)g.dot(cx+x+1,cy+y-1,greens[k+1]);
      }
    }
    for(let j=0;j<19;j++){
      const angle=rand()*PI;
      g.oval(cx+cos(angle)*radius*.40+radius*.12,cy+3+sin(angle)*height*.3,radius*.15,height*.27,greens[2]);
    }
    const dots=rng(254);
    for(let j=0;j<radius*1.4;j++){
      const dx=radius*(dots()-.38),dy=height*(dots()*.52-.08);
      const k=2+round(dots()*2);
      g.bar(cx+dx,cy+dy,1+dots()*3,greens[k]);
      if(!(j%9))grass(g,cx+dx,cy+dy,2+dots()*4,2,dots);
    }
    for(let i=0;i<radius*1.42;i++){
      const u=rand()*2-1,y=cy+height*sqrt(1-u*u)*(rand()*2-1);
      const x=cx+radius*u;
      if(abs(u)<.24)continue;
      const k=u<-.1||rand()<.28?4:2;
      if(i%6===0)flower(g,x,y,Math.floor(rand()*flowers.length),rand);
      else grass(g,x,y,2+rand()**2*7,k,rand);
    }
    for(const sign of [-1,1]){
      for(let j=0;j<8;j++){
        const x=cx+radius*sign*(.52+rand()*.39),y=cy+(rand()-.65)*height;
        rock(g,x,y,rand()*radius*.047+3,rand,1);
      }
      fern(g,cx+radius*sign*.61,cy,10+rand()*6,rand,2);
      fern(g,cx+radius*sign*.84,cy-4,7+rand()*5,rand,3);
    }
    const shrooms=pal("372139 864437 d85937 f38946 ffe096 fff9dc");
    const mushroom=["..0000..",".032230.","02352320","02223220","01111110",".00440..","..0450..","..0440.."];
    const shroomX=cx-radius*.49;
    g.sprite(mushroom,shroomX-4,cy-.1*height-7,shrooms);
    g.sprite(mushroom,shroomX+4,cy-.1*height-4,shrooms);
    for(let i=0;i<12;i++)flower(g,cx+radius*(.25+rand()*.33),cy+rand()*height*.67,i%4,rand);
  }
  function edges(g,rand){
    const {w,h}=g;
    const lilies=pal("174848 247257 438953 79b451 bbcd5b");
    for(const side of [-1,1]){
      const e=side<0?0:w;
      for(let i=0;i<27;i++){
        const x=e-side*w*(.1+rand()*.24),y=h*(.86+rand()*.135),r=rand()*5+1;
        g.oval(x,y+1,r+1,r*.6,lilies[0]);
        g.oval(x,y,r,r*.48,lilies[2]);
        g.bar(x-r*.56,y-r*.4,r,lilies[4]);
        g.dot(x+2,y,lilies[0]);
        if(i%7===0)g.sprite(["..1..","31113",".323."],x-2,y-4,flowers);
      }
      for(let j=0;j<43;j++){
        const t=rand()**1.7,x=e-side*t*w*.27,y=h*(.885+t*.156+rand()*.07);
        rock(g,x,y,w*(.02+rand()*.04),rand,0);
        grass(g,x,y-4,5+rand()*21,1,rand);
        if(j%5===0)fern(g,x,y,w*(.028+rand()*.036),rand,1);
      }
      for(let i=0;i<12;i++){
        const t=rand(),x=e-side*w*t*.35;
        bower(g,x,h*(.92+t*.17),w*(.033+.041*rand()),pal("0c2938 103e44 195046"),rand);
      }
      for(let i=0;i<35;i++){
        const u=rand(),x=e-side*w*u*.27,y=h*(.90+u*.14+rand()*.04);
        grass(g,x,y,4+rand()*9,2,rand);
        if(i%3===0)flower(g,x,y,round(rand()*5),rand);
      }
    }
  }

  // Bark is painted along the direction of each actual limb. The cross section
  // narrows from its live load to the load supported beyond the next junction.
  const bark=pal("2e292f 412938 57313a 734136 955238 b46b3c d9904d f4b666 ffdb86");
  function tube(g,path,r0,r1,z,seed,tint=bark){
    const rand=rng(seed);
    const steps=Math.ceil(path.slice(1).reduce((d,b,i)=>d+dist(b,path[i]),0)*z*1.4)+1;
    const samples=[];
    for(let i=0;i<=steps;i++){
      const t=i/steps*z,p=point(path,t),R=Math.max(.56,mix(r0,r1,t)*(1+.035*sin(t*16+seed%41)));
      samples.push({x:p.x,y:p.y,R,t});
    }
    for(const [size,off,k] of [[1.03,0,0],[.95,.004,1],[.85,.105,2],[.72,.21,3],
                                 [.52,.39,4],[.33,.55,5],[.155,.70,6]]){
      if(k>0&&r0*(1-size)<.38)continue;
      for(const {x,y,R,t} of samples){
        const shift=off*(.91+.08*sin(t*9+seed%27))*R;
        const r=R*size+(k===0?.46:0);
        g.oval(x-shift*.93,y-shift*.55,r,r,tint[k]);
      }
    }
    if(r0<2.6)return;
    // Irregular longitudinal streaks break up the bands of the bark.
    for(let j=0;j<r0*1.9;j++){
      const f=rand()*1.6-.81,begin=rand()*.94,end=begin+.08+rand()*.53;
      const light=f<-.32,wt=rand();
      const c=tint[light?(wt<.32?3:7):(wt<.55?1:4)];
      for(const a of samples){
        if(a.t<begin||a.t>end||a.R<1.65)continue;
        const disp=a.R*(f+sin((a.t-begin)*13+j)*.054);
        g.dot(a.x+disp,a.y+disp*.55,c);
        if(a.R>7&&a.t>begin+.04&&a.t<end-.05&&j%4===0)g.dot(a.x+disp+1,a.y+disp*.55,c);
      }
    }
  }
  // Follow a continuous leading shoot through its joints. Each fibre is an
  // offset of the same centreline with a taper derived from supported shoots.
  function timber(g,sections,seed,isTrunk){
    const rand=rng(seed^181);
    const pts=[];
    for(const part of sections){
      const span=part.path.length-1;
      const stop=part.z*span;
      if(stop<.001)continue;
      const n=Math.max(1,Math.ceil(stop));
      for(let i=0;i<=n;i++){
        if(!i&&pts.length)continue;
        const t=part.z*i/n,q=point(part.path,t);
        const taper=1-(1-ease((part.z-.66)/.34))*.88*(i/n)**2;
        pts.push({...q,r:mix(part.r0,part.r1,t)*taper});
      }
    }
    if(pts.length<2)return;
    const N=pts.length-1,rad=pts[0].r;
    for(let i=0;i<=N;i++){
      const u=pts[i],j=6;
      const a=pts[Math.max(0,i-j)],b=pts[Math.min(N,i+j)];
      const length=dist(a,b)||1;
      u.nx=(a.y-b.y)/length;
      u.ny=(b.x-a.x)/length;
      if(isTrunk&&i<13){
        const w=(1-i/13)**1.5;
        u.nx=mix(u.nx,1,w);u.ny*=1-w;u.r*=1+w*.25;u.y+=w*rad*.31;
      }
    }
    function pos(i,f){
      const a=pts[i];
      return [a.x+a.nx*a.r*f,a.y+a.ny*a.r*f];
    }
    const left=pts.map((a,i)=>pos(i,-1.05));
    const right=pts.map((a,i)=>pos(i,1.05)).reverse();
    g.polygon(left.concat(right),bark[0]);
    const from=sections[0].path[0],to=sections[0].path.at(-1);
    const vein=rand()*TAU,dir=!isTrunk&&from.y-to.y<(to.x-from.x)*.63?-1:1;
    for(const [edge,shade] of [[.91,1],[.71,2],[.49,3],[.05,4],[-.35,5],[-.55,6],[-.76,4]]){
      const contour=pts.map((a,i)=>pos(i,-.91*dir));
      for(let i=N;i>=0;i--){
        const f=edge+(.09*sin(i*.162+vein+edge)+.052*sin(i*.34+edge*5))*(1-abs(edge));
        contour.push(pos(i,f*dir));
      }
      g.polygon(contour,bark[shade]);
    }
    // Anchor each group of streaks to a piece of wood. Extending the tip
    // must not reshuffle the bark on sections that have already grown.
    for(let base=0;base<N;base+=28){
      const texture=rng(seed^(base*1737));
      for(let j=0;j<Math.max(6,28*pts[base].r/21);j++){
        const a=base+floor(texture()*28),b=Math.min(N,a+floor(3+texture()*21));
        const f=texture()*1.6-.75;
        const c=bark[f<-.22?(texture()>.47?7:3):texture()<.48?1:4];
        for(let i=a;i<b;i++){
          if(pts[i].r<1.9)continue;
          const u=(i-a)/(b-a);
          const p=pos(i,(f+.12*sin(u*4))*dir);
          const q=pos(i+1,(f+.12*sin((u+1/(b-a))*4))*dir);
          g.line(...p,...q,c);
        }
      }
    }
    for(let k=0;k<N;k+=7+floor(rand()*28)){
      const u=pts[k];
      if(u.r<4.7||rand()<.5)continue;
      const p=pos(k,(-.74+rand()*.86)*dir);
      const rad=u.r*.24;
      for(let i=0;i<3;i++)g.oval(p[0],p[1]+(1-i)*.56,rad*(1-i*.32),rad*(1.6-i*.47),bark[[2,5,1][i]]);
    }
  }

  function rootFlare(g,goal,rad,islandWidth,s){
    const r=rng(9359),startY=goal.y-rad*1.52;
    for(let k=0;k<6;k++){
      const dir=k%2?1:-1;
      const side=dir*(.88-(k>>1)*.38);
      const span=dir*(.45+r()*.55)*Math.min(islandWidth*.43,rad*3.4)*(1-.09*k);
      const landing=goal.y+3+rad*(.19+.086*k);
      const path=[];
      for(let j=0;j<=16;j++){
        const u=j/16;
        path.push({x:goal.x+rad*side*.84+span*u**2+dir*sin(u*6)*rad*.13,
          y:mix(startY+rad*k*.19,landing,u**.87)+rad*sin(u*PI*3)*.052});
      }
      timber(g,[{path,r0:rad*(.23+.092*r()),r1:.32,z:Math.min(1,s)}],k*71+172,false);
    }
    for(let j=0;j<75;j++){
      const x=goal.x+(r()-.5)*rad*5,y=goal.y+rad*.7+r()*6+sin(x*.29)*1.55;
      g.bar(x,y,r()*3+1,greens[2+round(r()*3)]);
      if(j%5===0)grass(g,x,y,1+r()*5,2,r);
    }
  }

  function twine(g,p,q,r,seed,z=1) {
    const rand=rng(seed),k=rand()>.5?1:-1,n=7;
    const path=[];
    for(let i=0;i<=n;i++){
      const u=i/n;
      path.push({x:mix(p.x,q.x,u)+sin(PI*u)*r*k*1.35,y:mix(p.y,q.y,u)+sin(PI*u)*r*.77});
    }
    tube(g,path,r,.55,z,seed);
  }
  const leafPalettes=[
    pal("113c3a 18513f 206541 347b3e 53933d 77b13c 9bca46 c3dd5b e6ee79 fff6aa"),
    pal("143e3e 185546 1d694a 29834b 46a04d 70b544 97ca46 c5e354 e1ed6c fff6a1"),
    pal("333d31 5c4a30 816032 a77a36 c99241 e2aa49 f8c561 ffda74 ffea94 fff3b7"),
    pal("12363a 19483c 1b5745 26654b 367e4d 549a4f 79ac4c 99c85b c0dc72 f6eb93")
  ];
  // Groups of overlapping lobes form a stepped light/dark silhouette. Small
  // leaf strokes follow their local light boundary, never an image template.
  function puff(g,x,y,rx,ry,inks,light,seed){
    const r=rng(seed),tone=k=>inks[clamp(k+light,0,9)];
    if(rx<1||ry<1)return;
    const lumps=[];
    for(let j=0;j<17;j++){
      const a=j*TAU/17,rr=.62+r()*.47;
      lumps.push([rx*rr*cos(a),ry*rr*sin(a),(.12+r()*.39)*rx,(.16+r()*.42)*ry]);
    }
    const disk=(dy,dx,f,k)=>{
      g.oval(x+dx,y+dy,rx*.8*f,ry*.76*f,tone(k));
      for(const [a,b,w,h] of lumps)g.oval(x+dx+a*f,y+dy+b*f,w*f,h*f,tone(k));
    };
    disk(ry*.12,1,1,0);disk(0,0,1,1);disk(-ry*.12,-rx*.047,.94,2);
    disk(-ry*.23,-rx*.09,.79,3);
    // Fan-shaped planes, shaded separately, read as foliage even at 1×.
    for(let j=0;j<rx*1.85;j++){
      const theta=r()*TAU,s=sqrt(r());
      const a=cos(theta)*s,b=sin(theta)*s;
      const xx=x+rx*a,yy=y+ry*b;
      const k=clamp(Math.floor(3.4-b*2.1-a*1.1+r()*1.7),1,7);
      const w=(.10+.25*r())*rx,h=(.1+.31*r())*ry;
      g.oval(xx,yy,w,h,tone(k-1));
      g.oval(xx-1,yy-1,w*.93,h*.83,tone(k));
      if(k>=4)g.bar(xx-w*.45,yy-h,w*.64,tone(k+1));
    }
    for(let i=0;i<rx*ry*.31+rx*2;i++){
      const a=r()*TAU,u=sqrt(r())*1.14,dx=cos(a)*u,dy=sin(a)*u;
      const px=x+dx*rx,py=y+dy*ry,k=clamp(floor(4.7-dy*2.25-dx*1.3-u*.84+r()*2.3),1,8);
      const spread=1+r()*2.35;
      if(r()<.27&&i%4===0){
        g.dot(px+1,py+1,tone(k-2));g.dot(px,py,tone(k+1));
      }else{
        g.bar(px,py+1,spread,tone(k-2));g.bar(px-1,py,spread,tone(k));
        if(i%3===0)g.bar(px,py-1,spread*.72,tone(k+1));
      }
    }
    for(let j=0;j<rx*.78;j++){
      const f=r()*TAU,k=cos(f)+sin(f)<0?6:3;
      const w=cos(f)*1.1,h=sin(f)*1.12;
      const px=x+w*rx,py=y+h*ry;
      const sx=w*6,sy=h*4;
      g.line(px,py,px+sx,py+sy,tone(k-2));
      g.oval(px+sx,py+sy,1.42,1.1,tone(k+1));
      g.dot(px+sx-1,py+sy-1,tone(k+2));
    }
    if(light>=0&&rx>8)for(let k=0;k<rx*.19;k++){
      const a=r()*2-1,b=r()*1.5-.8,xx=x+rx*a,yy=y+ry*b;
      const tip=tone(7+(k%3));
      g.bar(xx-2,yy,2,tip);g.dot(xx+1,yy-1,tip);g.dot(xx,yy+1,tone(5));
      if(k%3===1)g.dot(xx-1,yy-1,tone(9));
    }
  }

  // The bud, fruit and seed sprites are attached only to actual records.
  const sprites={
    bud:{c:pal("163d35 398749 72c94a b9ea58 f1ff95"),s:[
      "...........0000","..........03440",".........032230",".........022110","00000...021100.","043330..0100...","03222200010....",".011111010.....","...0000010.....",".......010.....",".......010.....",".......000....."]},
    fruit:{c:pal("382733 72253b b93237 f25437 ff9e4c fff6a0 6ea33c a4dc39"),s:[
      "......00..0000","......00.07760",".......007660.","...000.06000..","..0433003330..",".044433333320.","0455433333320.","0454333333320.","0433333333220.","0233333332210.",".02333322210..",".01222221110..","..011110110...","...0000.00...."]},
    seed:{c:pal("39263a 804434 c6793d fac35a fff1a8"),s:[
      ".......0000",".....003440","....0334420","...03444320","..034433210",".0344333210","0344332210.","033322210..","02222110...","0111100....",".0000......"]}
  };
  function pinRecords(items,goal,base,density){
    const places=[];
    const room=8+11/density;
    for(const t of items)for(const kind of t.icons){
      const dx=t.x>base.w*.60?-1:1,dy=kind==="bud"?-1:1;
      let best=null;
      for(const [i,[a,b]] of [[15,15],[-16,15],[23,9],[-23,9],[10,23],[-10,23],
            [27,0],[-27,0],[22,-14],[-22,-14],[28,14],[-28,14]].entries()){
        const q={x:round(t.x+a*dx),y:round(t.y+b*dy)};
        let cost=i;
        if(q.x<11||q.x>base.w-11||q.y<10||q.y>base.h-10)cost+=800;
        if(Math.abs(q.x-goal.x)*density<62&&q.y>=goal.y-9/density)cost+=140;
        for(const v of items){
          cost+=Math.max(0,room-dist(q,v))*8;
          // Keep fruit clear of the centre of the underlying wood.
          for(let j=3;j<v.path.length;j+=5){
            if(dist(q,v.path[j])<7){cost+=6;break}
          }
        }
        for(const p of places)cost+=Math.max(0,17-dist(p,q))*14;
        if(!best||cost<best.cost)best={...q,kind,index:t.index,cost};
      }
      places.push(best);
    }
    return places;
  }
  function record(g,t,p){
    const {kind,x,y}=p,glyph=sprites[kind];
    const end=y+(kind==="bud"?4:-6);
    g.line(t.x,t.y,x,end,bark[1],1.7);
    g.line(t.x,t.y-1,x,end-1,bark[6]);
    g.sprite(glyph.s,x-7,y-7,glyph.c);
  }
  function create(data,map) {
    const density=Math.min(3.5,Math.max(1,round(Math.min(map.width/448,map.height/342)*2)/2));
    const w=round(map.width/density),h=round(map.height/density);
    const world=p=>({x:(p.x/map.width+.5)*w,y:(p.y/map.height+.5)*h});
    const goal=world(map.goal),base=new Pixels(w,h);
    const horizon=round(h*.592),rand=rng(241);
    const islandWidth=Math.min(w*.32,Math.max(w*.212,h*.38),goal.x-12,w-goal.x-12);
    sky(base,horizon,rand);woodland(base,horizon,rand);water(base,horizon,rand);
    island(base,goal.x,goal.y,islandWidth,rand);
    edges(base,rand);
    const nf=Object.values(data.fruits),nb=Object.values(data.buds),ns=Object.values(data.seeds);
    const items=map.all.map(t=>{
      const x=world(t),icons=[];
      const fruits=nf.filter(f=>f.node===t.n.id);
      if(nb.some(b=>b.node===t.n.id&&["new","sleep"].includes(b.action)))icons.push("bud");
      if(fruits.length)icons.push("fruit");
      if(ns.some(s=>fruits.some(f=>f.id===s.fruit)&&!s.sprout))icons.push("seed");
      return {...x,index:t.index,parent:t.parent?.index??-1,branch:t.n.branch,seed:t.seed,
              path:t.path.map(world),state:t.n.state,icons};
    });
    const xs=items.map(t=>t.x),rise=goal.y-Math.min(...items.map(t=>t.y));
    const spread=Math.max(goal.x,...xs)-Math.min(goal.x,...xs);
    const slender=ease((.76-spread/rise)/.60)*ease((items.length-3)/5);
    const records=pinRecords(items,goal,base,density);
    // Resolve the leading shoot once so that branches keep the same join
    // and grain when a later question continues the main line.
    const leader=map.all.map(t=>{
      let best;
      for(const child of t.children){
        if(!best||!child.n.branch||(best.n.branch&&child.size>best.size))best=child;
      }
      return best?.index??-1;
    });
    return {base,goal,items,records,leader,islandWidth,rise,slender,unit:map.unit/density,density};
  }
  const ease=x=>{const t=clamp(x,0,1);return t*t*(3-2*t)};
  // A shoot begins at the moving tip. As its first child extends, keep the
  // old leaf fans and progressively replace them with smaller interior ones.
  function crown(front,clumps,sprays,t,origin,scene,width,maturity,growth,age,end){
    const {goal,unit,slender,rise}=scene;
    const w=end?1-maturity:maturity;
    if(w<=0||(!end&&t.index===0)||!growth)return;
    const main=!t.branch,stopped=t.state==="stopped";
    const r=rng(t.seed+712);
    // On a long unbranched stem, leave the lower bole exposed and put
    // broader fans of foliage near the crown.
    const h=clamp((goal.y-origin.y)/rise,0,1),fan=slender*ease((h-.25)/.46);
    const spread=1+slender*(.08+sin(PI*ease((h-.26)/.84))*.67);
    const cover=end?1:mix(1,.05+.95*ease((h-.22)/.34),slender);
    const size=(end?1:main?.64:.74)*(stopped?.74:1)*age;
    const detail=mix(Math.min(1,.55+unit*.88),1,slender);
    const L=clamp((17+clamp(unit,.5,1.46)*18)*size,10,47)*growth*Math.sqrt(w)*cover*detail*(1+.21*fan);
    if(L<1.5)return;
    const tone=stopped?leafPalettes[2]:leafPalettes[t.seed%2];
    const light=main&&end?1:t.state==="hold"?-1:0;
    const n=main&&end?8:stopped?3:end?6:slender>.3?5:4;
    const slope=t.x<goal.x?-1:1;
    for(let k=0;k<n;k++){
      const a=PI*(k+.24+r()*.5)/n;
      const factor=.58+r()*.67;
      const dx=L*spread*(cos(a)*1.24+(main?0:slope*.39))*factor;
      const dy=L*(sin(a)*.78+.12)*factor;
      const q={x:origin.x+dx,y:origin.y-dy};
      const radius=L*(.46+r()*.49);
      const c={...q,rx:radius,ry:radius*(.48+r()*.26),tone,light:light+(k===0?-1:0),seed:t.seed+k*317};
      clumps.push(c);
      if(end||k%2===0||slender>.18)sprays.push({t:origin,q,r:Math.min(width*.72,L*.105),seed:t.seed+k*941});
      if(k%2===1){
        front.push({...c,x:q.x+dx*.25,y:q.y-dy*.26-1,rx:radius*.86,ry:radius*(.32+r()*.25),seed:t.seed+82+k});
      }
    }
  }
  // Texture on long runs of wood. The tiny spurs carry no node or fruit.
  function scarLeaves(front,clumps,sprays,t,step){
    const path=t.path,length=dist(path[0],t);
    if(length<68)return;
    const r=rng(t.seed^1687);
    const count=length>135?2:1;
    for(let j=0;j<count;j++){
      const u=(j+.87+r()*.28)/(count+1.1);
      const size=ease((step-u*.72-.06)/.36);
      if(size<.03)continue;
      const p=point(path,u),a=point(path,u-.06),b=point(path,u+.06);
      const handed=b.x-a.x>0?1:-1;
      const sign=Math.abs(b.y-a.y)>Math.abs(b.x-a.x)?(r()<.5?-1:1):handed;
      const spread=Math.min(length*.22,23)*size;
      const q={x:p.x+sign*spread*(.45+r()*.75),y:p.y-spread*(.85+r()*.52)};
      sprays.push({t:p,q,seed:t.seed+j*501,r:spread*.105});
      const tone=leafPalettes[t.seed%2];
      const k=spread*(.47+r()*.28);
      const c={...q,rx:k,ry:k*.61,tone,light:-1,seed:t.seed+127+j};
      clumps.push(c);
      front.push({...c,x:q.x-k*.34,y:q.y-k*.31,rx:k*.88,ry:k*.53,light:0,seed:c.seed+117});
      if(k>6){
        const tip={x:mix(p.x,q.x,.64)-sign*k*.92,y:q.y-k*.15};
        sprays.push({t:point([p,q],.46),q:tip,seed:t.seed,r:1});
        front.push({...c,...tip,rx:k*.58,ry:k*.38,light:0,seed:c.seed+69});
      }
    }
  }

  function render(scene,step){
    const {base,items,goal,islandWidth}=scene;
    const g=new Pixels(base.w,base.h,base.data);
    const s=clamp(step,0,items.length);
    const count=Math.ceil(s);
    if(count===0)return g;
    const load=new Array(count).fill(0),children=new Array(count).fill(0);
    for(let i=count-1;i>=0;i--){
      const parent=items[i].parent;
      load[i]+=Math.min(1,s-i);
      if(parent>=0){load[parent]+=load[i];children[parent]+=Math.min(1,s-i)}
    }
    const baseRadius=Math.min(22,1.2+Math.sqrt(s)*4.05)*Math.min(1.1,g.h/355);

    const width=load.map((n,i)=>baseRadius*(.075+.74*Math.pow(Math.max(.024,(n-.65)/s),.62))*
                                       (items[i].branch?.74:1));
    const clumps=[],front=[],sprays=[];
    for(let i=0;i<count;i++){
      const t=items[i],phase=s-i;
      const p=point(t.path,ease(phase/.72));
      const age=.61+.39*ease((s-1)/2);
      const maturity=ease((children[i]-.08)/.91);
      const growth=Math.sqrt(ease((phase-.50)/.5));
      for(const end of [false,true]){
        crown(front,clumps,sprays,t,p,scene,width[i],maturity,growth,age,end);
      }
      scarLeaves(front,clumps,sprays,t,phase);
    }
    for(const c of clumps)puff(g,c.x,c.y,c.rx,c.ry,leafPalettes[3],c.light-1,c.seed);
    for(const a of sprays)twine(g,a.t,a.q,a.r,a.seed);
    const {leader}=scene;
    for(let i=count-1;i>=0;i--){
      if(i>0&&leader[items[i].parent]===i)continue;
      const chain=[];
      for(let j=i;j!==-1&&j<count;j=leader[j]){
        const t=items[j],r0=j===0?baseRadius:width[t.parent];
        const radius=j===i&&i>0?Math.max(width[i],r0*.64):r0;
        chain.push({path:t.path,r0:radius,r1:width[j],z:ease((s-j)/.72)});
      }
      timber(g,chain,items[i].seed,!i);
    }
    rootFlare(g,goal,baseRadius,islandWidth,s);
    for(const c of front)puff(g,c.x,c.y,c.rx,c.ry,c.tone,c.light,c.seed);
    const tufts=rng(622);
    for(let i=0;i<54;i++){
      const x=goal.x+(tufts()-.5)*baseRadius*2.95;
      const y=goal.y+baseRadius*(.42+.33*tufts()-.11*cos(x*.26))+1;
      if(i%4)g.bar(x,y,1+tufts()*3,greens[1+round(tufts()*2)]);
      else grass(g,x,y,2+tufts()*3,2,tufts);
    }
    const r=rng(716);
    for(let i=0;i<24;i++){
      const x=goal.x+(r()-.5)*islandWidth*.85;
      if(abs(x-goal.x)<baseRadius*.72)continue;
      const y=goal.y+5+r()*12;
      if(i%3===0)flower(g,x,y,i%6,r);else grass(g,x,y,3+r()*5,2,r);
    }
    for(const p of scene.records)if(s-p.index>=.92)record(g,items[p.index],p);
    return g;
  }
  return {create,render};
})();
if(typeof module==="object"&&module.exports)module.exports=Landscape;
