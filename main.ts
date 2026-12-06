import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// Offline raster newspaper. Coordinates are authored for a square 1024px canvas.
const W = 1024, H = 1024;
type C = readonly [number, number, number];
const ink: Record<string, C> = {
  paper: [246, 243, 234], white: [255, 254, 249], navy: [22, 39, 57],
  blue: [70, 112, 137], red: [190, 65, 52], gold: [223, 176, 91],
  gray: [94, 105, 113], line: [212, 205, 191], light: [226, 231, 226],
  darkblue: [38, 61, 79], sky: [70, 92, 112], sand: [194, 169, 125],
};
const rgb = Buffer.alloc(W * H * 3);
function box(x:number,y:number,w:number,h:number,c:C):void {
  const xa=Math.max(0,Math.floor(x)), xb=Math.min(W,Math.ceil(x+w));
  const ya=Math.max(0,Math.floor(y)), yb=Math.min(H,Math.ceil(y+h));
  for(let yy=ya;yy<yb;yy++) for(let xx=xa;xx<xb;xx++){
    const p=(yy*W+xx)*3; rgb[p]=c[0]; rgb[p+1]=c[1]; rgb[p+2]=c[2];
  }
}
function disk(cx:number,cy:number,r:number,c:C):void {
  const r2=r*r;
  for(let y=Math.max(0,Math.floor(cy-r));y<Math.min(H,Math.ceil(cy+r));y++)
    for(let x=Math.max(0,Math.floor(cx-r));x<Math.min(W,Math.ceil(cx+r));x++) if((x-cx)**2+(y-cy)**2<=r2){
      const p=(y*W+x)*3;rgb[p]=c[0];rgb[p+1]=c[1];rgb[p+2]=c[2];
    }
}
function stroke(x1:number,y1:number,x2:number,y2:number,c:C,t=2):void {
  const n=Math.max(Math.abs(x2-x1),Math.abs(y2-y1),1);
  for(let i=0;i<=n;i++){const q=i/n;box(x1+(x2-x1)*q-t/2,y1+(y2-y1)*q-t/2,t,t,c);}
}
function frame(x:number,y:number,w:number,h:number,fill:C):void {
  box(x,y,w,h,ink.line);box(x+2,y+2,w-4,h-4,fill);
}
// A tiny embedded 5x7 display alphabet; no fonts or external assets are loaded.
const G:Record<string,number[]>={
' ':[0,0,0,0,0,0,0],A:[14,17,17,31,17,17,17],B:[30,17,17,30,17,17,30],C:[14,17,16,16,16,17,14],D:[30,17,17,17,17,17,30],E:[31,16,16,30,16,16,31],F:[31,16,16,30,16,16,16],G:[14,17,16,23,17,17,15],H:[17,17,17,31,17,17,17],I:[14,4,4,4,4,4,14],J:[7,2,2,2,18,18,12],K:[17,18,20,24,20,18,17],L:[16,16,16,16,16,16,31],M:[17,27,21,21,17,17,17],N:[17,25,21,19,17,17,17],O:[14,17,17,17,17,17,14],P:[30,17,17,30,16,16,16],Q:[14,17,17,17,21,18,13],R:[30,17,17,30,20,18,17],S:[15,16,16,14,1,1,30],T:[31,4,4,4,4,4,4],U:[17,17,17,17,17,17,14],V:[17,17,17,17,17,10,4],W:[17,17,17,21,21,21,10],X:[17,17,10,4,10,17,17],Y:[17,17,10,4,4,4,4],Z:[31,1,2,4,8,16,31],
'0':[14,17,19,21,25,17,14],'1':[4,12,4,4,4,4,14],'2':[14,17,1,2,4,8,31],'3':[30,1,1,14,1,1,30],'4':[2,6,10,18,31,2,2],'5':[31,16,16,30,1,1,30],'6':[14,16,16,30,17,17,14],'7':[31,1,2,4,8,8,8],'8':[14,17,17,14,17,17,14],'9':[14,17,17,15,1,1,14],
'.':[0,0,0,0,0,12,12],',':[0,0,0,0,4,4,8],':':[0,12,12,0,12,12,0],';':[0,12,12,0,4,4,8],'-':[0,0,0,31,0,0,0],'/':[1,2,2,4,8,8,16],"'":[12,12,4,0,0,0,0],'"':[10,10,0,0,0,0,0],'?':[14,17,1,2,4,0,4],'!':[4,4,4,4,4,0,4],'+':[0,4,4,31,4,4,0],'&':[12,18,20,8,21,18,13],'(':[2,4,8,8,8,4,2],')':[8,4,2,2,2,4,8], '#':[10,31,10,10,31,10,0]
};
function text(s:string,x:number,y:number,k:number,c:C):void {
  const value=s.toUpperCase().replace(/[^A-Z0-9 .,:;\-/'"?!+&()#]/g,' ');
  for(let i=0;i<value.length;i++){
    const glyph=G[value[i]]??G[' '];
    for(let gy=0;gy<7;gy++)for(let gx=0;gx<5;gx++)if(glyph[gy]&(1<<(4-gx))) box(x+i*6*k+gx*k,y+gy*k,k,k,c);
  }
}
function wrap(s:string,cols:number):string[]{
  const words=s.toUpperCase().replace(/[^A-Z0-9 .,:;\-/'"?!+&()#]/g,' ').trim().split(/\s+/);const out:string[]=[];let row='';
  for(const word of words){if(row&&row.length+word.length+1>cols){out.push(row);row=word;}else row+=(row?' ':'')+word;}
  if(row)out.push(row);return out;
}
function paragraph(s:string,x:number,y:number,width:number,k:number,c:C,max=5):number{
  const lines=wrap(s,Math.floor(width/(6*k))).slice(0,max);
  lines.forEach((line,i)=>text(line,x,y+i*(7*k+5),k,c));return lines.length*(7*k+5);
}
function flag(s:string,x:number,y:number,bg:C,fg:C=ink.white):void{box(x,y,s.length*7+18,23,bg);text(s,x+9,y+7,1,fg);}
function credit(x:number,y:number,w:number):void{stroke(x,y-9,x+w,y-9,ink.line,1);text('REUTERS  /  6 DEC 2026',x,y,1,ink.gray);}

// Gaza: night skyline, crescent and restrained lit windows, not an attack depiction.
function skyline(x:number,y:number):void{
  box(x,y,208,188,ink.darkblue);disk(x+157,y+39,18,ink.gold);disk(x+166,y+33,18,ink.darkblue);
  for(let i=0;i<8;i++)disk(x+18+i*24,y+72+(i%2)*12,1,ink.light);
  const buildings=[[10,119,36,69],[49,99,47,89],[99,115,34,73],[137,90,60,98]];
  for(const [bx,by,bw,bh] of buildings)box(x+bx,y+by,bw,bh,ink.sky);
  for(const [wx,wy] of [[18,132],[31,132],[58,111],[77,111],[58,132],[77,132],[107,129],[119,129],[146,103],[164,103],[181,103],[146,126],[164,126],[181,126]])box(x+wx,y+wy,4,6,ink.gold);
  box(x+8,y+184,192,4,ink.red);
}
function coast(x:number,y:number):void{
  for(let i=0;i<5;i++){stroke(x,y+i*10,x+69,y+i*10,ink.blue,2);stroke(x+78,y+i*10,x+145,y+i*10,ink.blue,2);}
  box(x+173,y+7,9,38,ink.sand);disk(x+177,y+3,4,ink.gold);
}
function derrick(x:number,y:number):void{
  stroke(x+4,y+51,x+61,y+51,ink.sand,3);stroke(x+15,y+49,x+33,y+7,ink.sand,3);stroke(x+33,y+7,x+55,y+49,ink.sand,3);stroke(x+22,y+31,x+45,y+31,ink.sand,2);stroke(x+33,y+8,x+33,y+44,ink.red,2);disk(x+33,y+7,4,ink.gold);
}
function works(x:number,y:number):void{
  box(x,y+28,66,29,ink.sky);box(x+10,y+12,13,45,ink.darkblue);box(x+42,y+4,12,53,ink.darkblue);
  for(const wx of [7,22,38,53])box(x+wx,y+39,5,7,ink.gold);
  stroke(x+91,y+23,x+132,y+23,ink.navy,2);stroke(x+111,y+15,x+111,y+31,ink.navy,2);stroke(x+96,y+18,x+96,y+28,ink.navy,2);stroke(x+126,y+18,x+126,y+28,ink.navy,2);disk(x+111,y+23,4,ink.red);
}

// Page furniture: a high-contrast broadsheet header and date rail.
box(0,0,W,H,ink.paper);box(0,0,W,148,ink.navy);box(26,25,7,96,ink.red);
text('WORLD',54,18,6,ink.paper);text('BRIEFING',58,82,3,ink.gold);stroke(628,24,628,121,ink.sky,2);
text('SUNDAY  /  GLOBAL EDITION',657,35,2,ink.paper);text('06 DECEMBER 2026',657,67,2,ink.gold);text('FIVE REPORTS  •  ONE DAY',657,101,1,ink.light);
box(26,161,972,3,ink.red);text('WORLD DESK   /   REPORTING DATE: SUNDAY 6 DECEMBER 2026 UTC',30,174,1,ink.gray);

// Lead module: typography on the left, symbolic Gaza skyline to the right.
frame(26,197,638,374,ink.navy);flag('LEAD  /  MIDDLE EAST',49,216,ink.red);text('GAZA STRIKE',50,253,4,ink.white);text('ISRAELI MILITARY SAYS',50,294,2,ink.gold);text('HAMAS CHIEF KILLED',50,320,3,ink.white);
paragraph("Israel's military said Hamas armed-wing chief Nafez Sbeih was killed in a Gaza strike. Medics and Gaza Health Ministry reported six deaths, including two children, and 12 injured.",50,363,350,2,ink.light,7);
credit(50,535,350);skyline(430,337);

// Tall numerical sidebar marks the other major casualty update and its attribution.
frame(681,197,317,374,ink.white);box(683,199,313,8,ink.red);flag('AFRICA',704,217,ink.navy);text('NIGERIA',704,255,1,ink.gray);text('80',701,279,10,ink.red);text('DEATHS',704,375,3,ink.navy);text('IN PLATEAU',704,406,2,ink.navy);text('ATTACKS',704,431,2,ink.navy);
paragraph('A local official and youth group said the toll rose to 80.',704,467,270,2,ink.navy,4);credit(704,541,270);

// Three compact but equal-width dispatch cards complete the page.
interface Card{left:number;section:string;place:string;heading:string[];copy:string;accent:C;art:'sea'|'mine'|'plant'}
const cards:Card[]=[
 {left:26,section:'ASIA PACIFIC',place:'BONDI BEACH',heading:['MEMORIAL','DRAWS THOUSANDS'],copy:'Thousands attended the attack-anniversary memorial. The 2025 attack killed 15 people.',accent:ink.blue,art:'sea'},
 {left:356,section:'SOUTH ASIA',place:'PAKISTAN',heading:['HOSTAGES','19 FREED'],copy:'Regional minister: 3 foreign nationals killed. Interior minister: 23 workers taken hostage; 19 freed.',accent:ink.sand,art:'mine'},
 {left:686,section:'EASTERN EUROPE',place:'TVER REGION',heading:['DRONES STRIKE','FACTORY'],copy:'The governor said Ukrainian drones hit a factory; the fire was extinguished and no injuries were reported.',accent:ink.blue,art:'plant'}
];
for(const item of cards){const x=item.left,y=594,w=312,h=380;frame(x,y,w,h,ink.white);box(x+2,y+2,w-4,7,item.accent);text(item.section,x+20,y+26,1,item.accent);text(item.place,x+20,y+47,1,ink.gray);text(item.heading[0],x+20,y+75,2,ink.navy);text(item.heading[1],x+20,y+99,2,ink.navy);stroke(x+20,y+125,x+w-20,y+125,ink.line,2);paragraph(item.copy,x+20,y+145,w-40,2,ink.navy,6);
  const ay=y+274;if(item.art==='sea')coast(x+23,ay);else if(item.art==='mine')derrick(x+222,ay-3);else works(x+161,ay-1);credit(x+20,y+349,w-40);
}
box(26,989,972,2,ink.navy);text('REUTERS ATTRIBUTION ON EVERY REPORT   /   NO SINGLE GREGORIAN ANNIVERSARY DATE IMPLIED',30,999,1,ink.gray);

function checksum(buf:Buffer):number{let a=0xffffffff;for(const byte of buf){a^=byte;for(let b=0;b<8;b++)a=(a>>>1)^(0xedb88320&-(a&1));}return(a^0xffffffff)>>>0;}
function chunk(tag:string,payload:Buffer):Buffer{const name=Buffer.from(tag),size=Buffer.alloc(4),crc=Buffer.alloc(4);size.writeUInt32BE(payload.length);crc.writeUInt32BE(checksum(Buffer.concat([name,payload])));return Buffer.concat([size,name,payload,crc]);}
function png():Buffer{const raw=Buffer.alloc(H*(W*3+1));for(let y=0;y<H;y++){const dest=y*(W*3+1);raw[dest]=0;rgb.copy(raw,dest+1,y*W*3,(y+1)*W*3);}const head=Buffer.alloc(13);head.writeUInt32BE(W,0);head.writeUInt32BE(H,4);head[8]=8;head[9]=2;return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',head),chunk('IDAT',zlib.deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))]);}
const image=png();if(image.length>1048576)throw new Error(`Image exceeds 1 MiB: ${image.length}`);
const dir=process.env.OUTPUT_DIR||'/output';fs.mkdirSync(dir,{recursive:true});const dest=path.join(dir,'entry.png');fs.writeFileSync(dest,image);console.log(`Wrote ${dest} (${W}x${H}, ${image.length} bytes)`);
