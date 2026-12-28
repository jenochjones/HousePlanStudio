import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

const $ = s => document.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 9);
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
const dist=(x1,y1,x2,y2)=>Math.hypot(x2-x1,y2-y1);
const ROOM_COLORS={'Living Room':'#f3dfba','Kitchen':'#cfe5d8','Bedroom':'#d7def2','Primary Bedroom':'#c9d4f0','Bathroom':'#cde8ef','Dining Room':'#f2d5c4','Office':'#e3d7ef','Garage':'#d8d8d8','Laundry':'#d9ecdf','Hallway':'#eee6d6','Closet':'#e8e0d2','Porch':'#dcc7a8'};
const OBJ={
 sofa:[7,3,2.8,'#7d8fb3'],bed:[5,6.7,2.2,'#b8c4dd'],table:[6,3.5,2.5,'#a9744f'],desk:[5,2.5,2.5,'#8a6a4f'],
 counter:[8,2.2,3,'#d9d2c4'],island:[6,3,3,'#cbb99e'],fridge:[3,2.7,6,'#c9ced6'],stove:[2.7,2.5,3,'#555b66'],
 toilet:[1.7,2.4,2.6,'#f2f2f2'],tub:[5,2.5,1.8,'#eef4f6'],shower:[3.5,3.5,7,'#bcd9e2'],stairs:[3.5,11,7,'#b08a5e'],
 car:[6,14,4.8,'#9c4a42'],tree:[4,4,11,'#4e7d4a']};

let project, tool='select', level=1, selected=null, drag=null, preview=null;
let view={scale:17,ox:0,oy:0};
let undoStack=[], redoStack=[];

function blankProject(){return {format:'houseplan-studio',version:1,name:'My House Concept',
 settings:{wallHeight:9,roofType:'gable',roofHeight:6,wallColor:'#e8ddcb',roofColor:'#5b4a42'},
 walls:[],rooms:[],openings:[],objects:[]};}
function wall(x1,y1,x2,y2,lvl=1){const w={id:uid(),kind:'wall',x1,y1,x2,y2,level:lvl,thickness:.5,color:null};project.walls.push(w);return w;}
function room(name,x,y,w,h,lvl=1){const r={id:uid(),kind:'room',name,x,y,w,h,level:lvl,color:ROOM_COLORS[name]||'#eee'};project.rooms.push(r);return r;}
function opening(type,w,t,width){const o={id:uid(),kind:'opening',type,wallId:w.id,t,width,
 height:type==='door'?6.8:4,sill:type==='door'?0:3,level:w.level};project.openings.push(o);return o;}
function object(type,x,y,rot=0){const [w,d]=OBJ[type];const o={id:uid(),kind:'object',type,x,y,w,d,rot,level,color:OBJ[type][3]};project.objects.push(o);return o;}

function sampleProject(){
 project=blankProject(); project.name='Sample Ranch House';
 room('Living Room',-20,-14,18,16); room('Kitchen',-2,-14,12,12); room('Dining Room',10,-14,10,12);
 room('Primary Bedroom',-20,2,16,12); room('Bathroom',-4,2,8,8); room('Bedroom',4,2,16,12); room('Hallway',-4,10,8,4);
 const s=wall(-20,-14,20,-14), e=wall(20,-14,20,14), n=wall(20,14,-20,14), w=wall(-20,14,-20,-14);
 wall(-2,-14,-2,2); wall(10,-14,10,-2); wall(-20,2,20,2); wall(-4,2,-4,14); wall(4,2,4,14); wall(-4,10,4,10);
 opening('door',s,.28,3.2); opening('window',s,.12,5); opening('window',s,.58,5); opening('window',s,.85,5);
 opening('window',n,.18,5); opening('window',n,.5,3); opening('window',n,.82,5);
 opening('window',w,.5,5); opening('window',e,.45,5); opening('door',e,.85,3);
 const mid=project.walls[6]; opening('door',mid,.3,3); opening('door',mid,.55,3); opening('door',mid,.82,3);
 level=1;
 object('sofa',-12,-8); object('table',15,-8); object('counter',4,-12.6); object('island',4,-8);
 object('fridge',8.8,-12.4); object('bed',-13,8); object('bed',13,8); object('tub',-1.5,4); object('toilet',2,4,90);
 object('tree',-26,-18); object('tree',26,16);
}
function allItems(){return [...project.rooms,...project.walls,...project.openings,...project.objects];}
function findItem(id){return allItems().find(i=>i.id===id);}
function snapshot(){return JSON.stringify(project);}
function pushUndo(){undoStack.push(snapshot()); if(undoStack.length>80)undoStack.shift(); redoStack=[];}
function restore(json){project=JSON.parse(json); selected=null; syncSettingsUI(); draw(); rebuild3D(); renderProps(); autosave();}
function autosave(){try{localStorage.setItem('houseplan-autosave',snapshot());}catch(e){}}
function setStatus(t){$('#status').textContent=t;}

/* ---------- 2D plan ---------- */
const canvas=$('#plan'), ctx=canvas.getContext('2d');
function resizeCanvas(){const r=canvas.parentElement.getBoundingClientRect(),d=devicePixelRatio||1;
 canvas.width=r.width*d;canvas.height=r.height*d;ctx.setTransform(d,0,0,d,0,0);draw();}
function toScreen(x,y){const r=canvas.getBoundingClientRect();return [r.width/2+view.ox+x*view.scale, r.height/2+view.oy+y*view.scale];}
function toWorld(px,py){const r=canvas.getBoundingClientRect();return [(px-r.width/2-view.ox)/view.scale,(py-r.height/2-view.oy)/view.scale];}
function snapVal(v){return $('#snap').checked?Math.round(v*2)/2:v;}
function snapPoint(x,y){
 let p=[snapVal(x),snapVal(y)];
 for(const w of project.walls)for(const e of [[w.x1,w.y1],[w.x2,w.y2]])
   if(dist(x,y,e[0],e[1])<0.9)return [...e];
 return p;
}
function wallPoint(w,t){return [w.x1+(w.x2-w.x1)*t,w.y1+(w.y2-w.y1)*t];}
function wallLen(w){return dist(w.x1,w.y1,w.x2,w.y2);}
function nearestWall(x,y,maxD=1.4){let best=null;
 for(const w of project.walls){if(w.level!==level)continue;
  const dx=w.x2-w.x1,dy=w.y2-w.y1,L2=dx*dx+dy*dy||1;
  const t=clamp(((x-w.x1)*dx+(y-w.y1)*dy)/L2,0,1),p=wallPoint(w,t),d=dist(x,y,p[0],p[1]);
  if(d<maxD&&(!best||d<best.d))best={w,t,d};}
 return best;}

function draw(){
 const r=canvas.getBoundingClientRect(); if(r.width<10)return;
 ctx.clearRect(0,0,r.width,r.height); ctx.fillStyle='#f4f1ea';ctx.fillRect(0,0,r.width,r.height);
 // grid
 const [x0,y0]=toWorld(0,0),[x1,y1]=toWorld(r.width,r.height);
 for(let gx=Math.floor(x0);gx<=x1;gx++){const [sx]=toScreen(gx,0);ctx.strokeStyle=gx%5===0?'#d8d0bf':'#e7e1d2';ctx.beginPath();ctx.moveTo(sx,0);ctx.lineTo(sx,r.height);ctx.stroke();}
 for(let gy=Math.floor(y0);gy<=y1;gy++){const [,sy]=toScreen(0,gy);ctx.strokeStyle=gy%5===0?'#d8d0bf':'#e7e1d2';ctx.beginPath();ctx.moveTo(0,sy);ctx.lineTo(r.width,sy);ctx.stroke();}
 // axes
 const [ax,ay]=toScreen(0,0);ctx.strokeStyle='#c9bfa8';ctx.beginPath();ctx.moveTo(ax,0);ctx.lineTo(ax,r.height);ctx.moveTo(0,ay);ctx.lineTo(r.width,ay);ctx.stroke();

 const ghost=$('#showOtherLevel').checked;
 for(const rm of project.rooms){if(rm.level!==level&&!ghost)continue;drawRoom(rm,rm.level!==level);}
 for(const o of project.objects){if(o.level!==level&&!ghost)continue;drawObject(o,o.level!==level);}
 for(const w of project.walls){if(w.level!==level&&!ghost)continue;drawWall(w,w.level!==level);}
 for(const o of project.openings){if(o.level!==level)continue;drawOpening(o);}
 if(preview)drawPreview();
 updateStats();
}
function drawRoom(rm,ghost){
 const [x,y]=toScreen(rm.x,rm.y);ctx.save();ctx.globalAlpha=ghost?.25:1;
 ctx.fillStyle=rm.color;ctx.fillRect(x,y,rm.w*view.scale,rm.h*view.scale);
 ctx.strokeStyle=selected===rm.id?'#e07b1f':'#b9ac93';ctx.lineWidth=selected===rm.id?3:1;
 ctx.strokeRect(x,y,rm.w*view.scale,rm.h*view.scale);
 ctx.fillStyle='#4a4234';ctx.textAlign='center';ctx.font='600 13px system-ui';
 ctx.fillText(rm.name,x+rm.w*view.scale/2,y+rm.h*view.scale/2-4);
 ctx.font='12px system-ui';ctx.fillStyle='#7a6f5c';
 ctx.fillText(`${rm.w} × ${rm.h} ft · ${Math.round(rm.w*rm.h)} sq ft`,x+rm.w*view.scale/2,y+rm.h*view.scale/2+14);
 ctx.restore();
}
function drawWall(w,ghost){
 const [x1,y1]=toScreen(w.x1,w.y1),[x2,y2]=toScreen(w.x2,w.y2);ctx.save();ctx.globalAlpha=ghost?.2:1;
 ctx.strokeStyle=selected===w.id?'#e07b1f':'#33302b';ctx.lineCap='round';
 ctx.lineWidth=Math.max(3,w.thickness*view.scale);
 ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
 if(selected===w.id||tool==='wall'){ctx.fillStyle='#e07b1f';
  for(const [x,y] of [[x1,y1],[x2,y2]]){ctx.beginPath();ctx.arc(x,y,5,0,7);ctx.fill();}}
 const mx=(x1+x2)/2,my=(y1+y2)/2;ctx.fillStyle='#6b5f4c';ctx.font='11px system-ui';ctx.textAlign='center';
 if(wallLen(w)>=6)ctx.fillText(wallLen(w).toFixed(1)+'′',mx,my-8);
 ctx.restore();
}
function drawOpening(o){
 const w=project.walls.find(v=>v.id===o.wallId);if(!w)return;
 const L=wallLen(w),a=wallPoint(w,o.t-o.width/2/L),b=wallPoint(w,o.t+o.width/2/L);
 const [x1,y1]=toScreen(a[0],a[1]),[x2,y2]=toScreen(b[0],b[1]);
 ctx.save();ctx.lineCap='butt';
 ctx.strokeStyle='#f4f1ea';ctx.lineWidth=Math.max(5,w.thickness*view.scale+2);
 ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
 ctx.strokeStyle=selected===o.id?'#e07b1f':(o.type==='door'?'#a9744f':'#3d7ea6');
 ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
 if(o.type==='door'){ // swing arc
   const ang=Math.atan2(y2-y1,x2-x1);
   ctx.strokeStyle='rgba(169,116,79,.65)';ctx.lineWidth=1.5;
   ctx.beginPath();ctx.arc(x1,y1,dist(x1,y1,x2,y2),ang,ang+Math.PI/2);ctx.stroke();
   ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x1+Math.cos(ang+Math.PI/2)*dist(x1,y1,x2,y2),y1+Math.sin(ang+Math.PI/2)*dist(x1,y1,x2,y2));ctx.stroke();
 } else {ctx.lineWidth=1.2;const dx=x2-x1,dy=y2-y1,n=Math.hypot(dx,dy)||1,ox=-dy/n*4,oy=dx/n*4;
   ctx.beginPath();ctx.moveTo(x1+ox,y1+oy);ctx.lineTo(x2+ox,y2+oy);ctx.moveTo(x1-ox,y1-oy);ctx.lineTo(x2-ox,y2-oy);ctx.stroke();}
 ctx.restore();
}
function drawObject(o,ghost){
 const [x,y]=toScreen(o.x,o.y);ctx.save();ctx.globalAlpha=ghost?.25:1;ctx.translate(x,y);ctx.rotate(o.rot*Math.PI/180);
 ctx.fillStyle=o.color;ctx.strokeStyle=selected===o.id?'#e07b1f':'#5c554a';ctx.lineWidth=selected===o.id?3:1.2;
 const w=o.w*view.scale,d=o.d*view.scale;
 if(o.type==='tree'){ctx.beginPath();ctx.arc(0,0,w/2,0,7);ctx.fill();ctx.stroke();}
 else if(o.type==='toilet'){ctx.beginPath();ctx.ellipse(0,0,w/2,d/2,0,0,7);ctx.fill();ctx.stroke();}
 else{ctx.beginPath();ctx.roundRect(-w/2,-d/2,w,d,4);ctx.fill();ctx.stroke();}
 if(o.type==='bed'){ctx.fillStyle='rgba(255,255,255,.75)';ctx.fillRect(-w/2+4,-d/2+4,w-8,d*.22);}
 if(o.type==='sofa'){ctx.fillStyle='rgba(255,255,255,.35)';ctx.fillRect(-w/2+4,-d/2+4,w-8,d*.3);}
 if(o.type==='stairs'){ctx.strokeStyle='rgba(0,0,0,.4)';for(let i=1;i<8;i++){ctx.beginPath();ctx.moveTo(-w/2,-d/2+d*i/8);ctx.lineTo(w/2,-d/2+d*i/8);ctx.stroke();}}
 ctx.fillStyle='#3d382f';ctx.font='10px system-ui';ctx.textAlign='center';
 ctx.fillText(o.type,0,3);ctx.restore();
}
function drawPreview(){
 ctx.save();ctx.strokeStyle='#e07b1f';ctx.setLineDash([6,4]);ctx.lineWidth=2.5;
 if(preview.kind==='wall'){const [x1,y1]=toScreen(preview.x1,preview.y1),[x2,y2]=toScreen(preview.x2,preview.y2);
  ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
  ctx.fillStyle='#e07b1f';ctx.font='bold 13px system-ui';ctx.fillText(dist(preview.x1,preview.y1,preview.x2,preview.y2).toFixed(1)+' ft',(x1+x2)/2,(y1+y2)/2-10);}
 if(preview.kind==='room'){const [x,y]=toScreen(Math.min(preview.x1,preview.x2),Math.min(preview.y1,preview.y2));
  ctx.strokeRect(x,y,Math.abs(preview.x2-preview.x1)*view.scale,Math.abs(preview.y2-preview.y1)*view.scale);}
 ctx.restore();
}
function updateStats(){
 const sq=project.rooms.reduce((s,r)=>s+r.w*r.h,0);
 const wl=project.walls.reduce((s,w)=>s+wallLen(w),0);
 $('#stats').innerHTML=`<b>${Math.round(sq).toLocaleString()} sq ft</b> of rooms<br>${project.rooms.length} rooms · ${project.walls.length} walls (${Math.round(wl)} ft)<br>${project.openings.length} doors/windows · ${project.objects.length} furnishings`;
}
function hitTest(x,y){
 for(const o of [...project.objects].reverse()){if(o.level!==level)continue;
  const a=-o.rot*Math.PI/180,dx=x-o.x,dy=y-o.y;
  const lx=dx*Math.cos(a)-dy*Math.sin(a),ly=dx*Math.sin(a)+dy*Math.cos(a);
  if(Math.abs(lx)<=o.w/2&&Math.abs(ly)<=o.d/2)return o;}
 for(const o of project.openings){if(o.level!==level)continue;const w=project.walls.find(v=>v.id===o.wallId);if(!w)continue;
  const p=wallPoint(w,o.t);if(dist(x,y,p[0],p[1])<Math.max(1,o.width/2))return o;}
 const nw=nearestWall(x,y,.8); if(nw)return nw.w;
 for(const r of [...project.rooms].reverse()){if(r.level!==level)continue;
  if(x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h)return r;}
 return null;
}
function pointerPos(e){const r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top];}

canvas.addEventListener('pointerdown',e=>{
 canvas.setPointerCapture(e.pointerId);
 const [px,py]=pointerPos(e);let [x,y]=toWorld(px,py);
 if(tool==='pan'||e.button===1){drag={type:'pan',px,py,ox:view.ox,oy:view.oy};return;}
 if(tool==='wall'||tool==='room'){const p=snapPoint(x,y);drag={type:tool,x1:p[0],y1:p[1]};preview={kind:tool,x1:p[0],y1:p[1],x2:p[0],y2:p[1]};return;}
 if(tool==='door'||tool==='window'){
   const nw=nearestWall(x,y,1.6);
   if(!nw){setStatus('Click directly on a wall to place a '+tool+'.');return;}
   pushUndo();const o=opening(tool,nw.w,clamp(nw.t,.05,.95),tool==='door'?3:4);
   selected=o.id;afterChange(tool==='door'?'Door placed.':'Window placed.');return;}
 if(tool==='object'){pushUndo();const p=snapPoint(x,y);const o=object($('#objectType').value,p[0],p[1]);
   selected=o.id;afterChange('Placed '+o.type+'. Drag it with Select, or press R to rotate.');return;}
 const hit=hitTest(x,y);
 if(tool==='erase'){if(hit){pushUndo();deleteItem(hit.id);afterChange('Deleted.');}return;}
 selected=hit?hit.id:null;renderProps();draw();
 if(hit){pushUndo();drag={type:'move',id:hit.id,startX:x,startY:y,orig:JSON.parse(JSON.stringify(hit)),moved:false};}
});
canvas.addEventListener('pointermove',e=>{
 const [px,py]=pointerPos(e);let [x,y]=toWorld(px,py);
 if(!drag)return;
 if(drag.type==='pan'){view.ox=drag.ox+px-drag.px;view.oy=drag.oy+py-drag.py;draw();return;}
 if(drag.type==='wall'||drag.type==='room'){
   let p=snapPoint(x,y);
   if(drag.type==='wall'&&e.shiftKey){ // lock to horizontal/vertical
     if(Math.abs(p[0]-drag.x1)>Math.abs(p[1]-drag.y1))p[1]=drag.y1;else p[0]=drag.x1;}
   preview.x2=p[0];preview.y2=p[1];draw();return;}
 if(drag.type==='move'){
   const it=findItem(drag.id);if(!it)return;const dx=snapVal(x-drag.startX),dy=snapVal(y-drag.startY);
   if(dx||dy)drag.moved=true;const o=drag.orig;
   if(it.kind==='wall'){it.x1=o.x1+dx;it.y1=o.y1+dy;it.x2=o.x2+dx;it.y2=o.y2+dy;}
   else if(it.kind==='room'){it.x=o.x+dx;it.y=o.y+dy;}
   else if(it.kind==='object'){it.x=o.x+dx;it.y=o.y+dy;}
   else if(it.kind==='opening'){const w=project.walls.find(v=>v.id===it.wallId);
     if(w){const nw=nearestWall(x,y,2);if(nw&&nw.w.id===w.id)it.t=clamp(nw.t,.03,.97);}}
   draw();renderProps();}
});
canvas.addEventListener('pointerup',e=>{
 if(!drag)return;
 if(drag.type==='wall'||drag.type==='room'){
   const p=preview;preview=null;
   if(drag.type==='wall'&&dist(p.x1,p.y1,p.x2,p.y2)>=1){pushUndo();const w=wall(p.x1,p.y1,p.x2,p.y2,level);selected=w.id;afterChange('Wall added: '+wallLen(w).toFixed(1)+' ft.');}
   else if(drag.type==='room'&&Math.abs(p.x2-p.x1)>=2&&Math.abs(p.y2-p.y1)>=2){
     pushUndo();const r=room($('#roomName').value,Math.min(p.x1,p.x2),Math.min(p.y1,p.y2),Math.abs(p.x2-p.x1),Math.abs(p.y2-p.y1),level);
     selected=r.id;afterChange(r.name+' added.');}
   else draw();
 }
 if(drag.type==='move'){if(drag.moved)afterChange('Moved.');else{undoStack.pop();}}
 drag=null;
});
canvas.addEventListener('wheel',e=>{e.preventDefault();const [px,py]=pointerPos(e);const [wx,wy]=toWorld(px,py);
 view.scale=clamp(view.scale*(e.deltaY<0?1.12:.89),4,60);
 const r=canvas.getBoundingClientRect();
 view.ox=px-r.width/2-wx*view.scale;view.oy=py-r.height/2-wy*view.scale;draw();},{passive:false});

function afterChange(msg){draw();rebuild3D();renderProps();autosave();if(msg)setStatus(msg);}
function deleteItem(id){
 const it=findItem(id);if(!it)return;
 project.walls=project.walls.filter(w=>w.id!==id);
 project.rooms=project.rooms.filter(r=>r.id!==id);
 project.objects=project.objects.filter(o=>o.id!==id);
 project.openings=project.openings.filter(o=>o.id!==id&&o.wallId!==id);
 if(selected===id)selected=null;
}
function fitPlan(){
 const pts=[];project.walls.forEach(w=>pts.push([w.x1,w.y1],[w.x2,w.y2]));
 project.rooms.forEach(r=>pts.push([r.x,r.y],[r.x+r.w,r.y+r.h]));
 if(!pts.length){view={scale:17,ox:0,oy:0};draw();return;}
 const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
 const w=Math.max(...xs)-Math.min(...xs)+8,h=Math.max(...ys)-Math.min(...ys)+8;
 const r=canvas.getBoundingClientRect();
 view.scale=clamp(Math.min(r.width/w,r.height/h),4,40);
 view.ox=-(Math.min(...xs)+Math.max(...xs))/2*view.scale;
 view.oy=-(Math.min(...ys)+Math.max(...ys))/2*view.scale;draw();
}

/* ---------- Properties panel ---------- */
function field(label,key,val,step=0.5,type='number'){
 return `<div class="propField"><label>${label}<input data-prop="${key}" type="${type}" step="${step}" value="${val}"></label></div>`;}
function renderProps(){
 const it=findItem(selected),body=$('#propBody');
 if(!it){body.innerHTML='<p class="hint">Select a wall, room, door, window, or piece of furniture to edit its size, position, and color here.</p>';return;}
 let h=`<p><b>${it.kind==='opening'?it.type:it.kind==='room'?it.name:it.kind==='object'?it.type:'Wall'}</b> · Level ${it.level}</p>`;
 if(it.kind==='room'){
   h+=`<div class="propField"><label>Name<input data-prop="name" type="text" value="${it.name}"></label></div>`;
   h+='<div class="propGrid">'+field('X (ft)','x',it.x)+field('Y (ft)','y',it.y)+field('Width (ft)','w',it.w)+field('Depth (ft)','h',it.h)+'</div>';
   h+=field('Floor color','color',it.color,0,'color');
 } else if(it.kind==='wall'){
   h+='<div class="propGrid">'+field('Start X','x1',it.x1)+field('Start Y','y1',it.y1)+field('End X','x2',it.x2)+field('End Y','y2',it.y2)+'</div>';
   h+=field('Thickness (ft)','thickness',it.thickness,0.1);
   h+=`<p class="hint">Length: ${wallLen(it).toFixed(1)} ft</p>`;
 } else if(it.kind==='opening'){
   h+='<div class="propGrid">'+field('Width (ft)','width',it.width)+field('Height (ft)','height',it.height)+
      field('Sill height (ft)','sill',it.sill)+field('Position along wall (0–1)','t',(+it.t).toFixed(2),0.01)+'</div>';
 } else if(it.kind==='object'){
   h+='<div class="propGrid">'+field('X (ft)','x',it.x)+field('Y (ft)','y',it.y)+field('Width (ft)','w',it.w)+field('Depth (ft)','d',it.d)+'</div>';
   h+=field('Rotation (°)','rot',it.rot,15)+field('Color','color',it.color,0,'color');
 }
 h+='<div class="row"><button id="propDup">Duplicate</button><button id="propDel">Delete</button></div>';
 body.innerHTML=h;
 body.querySelectorAll('[data-prop]').forEach(inp=>inp.addEventListener('change',()=>{
   pushUndo();const k=inp.dataset.prop;
   it[k]=inp.type==='number'?parseFloat(inp.value)||0:inp.value;
   if(k==='t')it.t=clamp(it.t,.02,.98);
   afterChange('Updated.');
 }));
 const d=$('#propDup'),x=$('#propDel');
 if(d)d.onclick=duplicateSelected; if(x)x.onclick=()=>{pushUndo();deleteItem(it.id);afterChange('Deleted.');};
}
function duplicateSelected(){
 const it=findItem(selected);if(!it)return;pushUndo();
 const c=JSON.parse(JSON.stringify(it));c.id=uid();
 if(c.kind==='wall'){c.x1+=2;c.y1+=2;c.x2+=2;c.y2+=2;}
 if(c.kind==='room'||c.kind==='object'){c.x+=2;c.y+=2;}
 if(c.kind==='opening')c.t=clamp(c.t+.12,.03,.97);
 project[{wall:'walls',room:'rooms',opening:'openings',object:'objects'}[c.kind]].push(c);
 selected=c.id;afterChange('Duplicated.');
}

/* ---------- Toolbar / settings ---------- */
$('#toolGrid').addEventListener('click',e=>{const b=e.target.closest('[data-tool]');if(!b)return;
 tool=b.dataset.tool;document.querySelectorAll('#toolGrid button').forEach(v=>v.classList.toggle('active',v===b));
 canvas.style.cursor=tool==='pan'?'grab':'crosshair';});
function setLevel(n){level=n;$('#level1').classList.toggle('active',n===1);$('#level2').classList.toggle('active',n===2);selected=null;draw();renderProps();setStatus('Editing level '+n+'.');}
$('#level1').onclick=()=>setLevel(1);$('#level2').onclick=()=>setLevel(2);
$('#showOtherLevel').onchange=draw;$('#snap').onchange=draw;
function syncSettingsUI(){
 $('#projectName').value=project.name;
 $('#wallHeight').value=project.settings.wallHeight;$('#roofType').value=project.settings.roofType;
 $('#roofHeight').value=project.settings.roofHeight;$('#wallColor').value=project.settings.wallColor;
 $('#roofColor').value=project.settings.roofColor;
}
for(const [id,key,num] of [['#wallHeight','wallHeight',1],['#roofHeight','roofHeight',1],['#roofType','roofType',0],['#wallColor','wallColor',0],['#roofColor','roofColor',0]])
 $(id).addEventListener('change',e=>{pushUndo();project.settings[key]=num?parseFloat(e.target.value):e.target.value;afterChange('Building settings updated.');});
$('#projectName').addEventListener('change',e=>{project.name=e.target.value;autosave();});
$('#undoBtn').onclick=()=>{if(!undoStack.length)return;redoStack.push(snapshot());restore(undoStack.pop());setStatus('Undone.');};
$('#redoBtn').onclick=()=>{if(!redoStack.length)return;undoStack.push(snapshot());restore(redoStack.pop());setStatus('Redone.');};
$('#deleteBtn').onclick=()=>{if(selected){pushUndo();deleteItem(selected);afterChange('Deleted.');}};
$('#duplicateBtn').onclick=duplicateSelected;
$('#fitBtn').onclick=fitPlan;
$('#rebuildBtn').onclick=()=>{rebuild3D();setStatus('3D model rebuilt from the plan.');};
document.querySelectorAll('.viewBtn').forEach(b=>b.onclick=()=>{
 document.querySelectorAll('.viewBtn').forEach(v=>v.classList.toggle('active',v===b));
 $('#panes').className=b.dataset.view==='3d'?'three':b.dataset.view;
 requestAnimationFrame(()=>{resizeCanvas();resize3D();});
});
addEventListener('keydown',e=>{
 if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?$('#redoBtn').click():$('#undoBtn').click();}
 else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='d'){e.preventDefault();duplicateSelected();}
 else if(e.key==='Delete'||e.key==='Backspace'){if(selected){pushUndo();deleteItem(selected);afterChange('Deleted.');}}
 else if(e.key.toLowerCase()==='r'){const it=findItem(selected);if(it&&it.kind==='object'){pushUndo();it.rot=(it.rot+45)%360;afterChange('Rotated.');}}
 else if(e.key==='Escape'){selected=null;draw();renderProps();}
});

/* ---------- Files: project save/load, GLB + PNG export ---------- */
function download(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);}
const safeName=()=> (project.name||'house').replace(/[^\w\- ]+/g,'').trim().replace(/\s+/g,'-').toLowerCase()||'house';
$('#saveProject').onclick=()=>{project.name=$('#projectName').value;
 download(new Blob([JSON.stringify(project,null,2)],{type:'application/json'}),safeName()+'.house.json');
 setStatus('Project file downloaded — re-open it here any time to keep editing.');};
$('#openProject').addEventListener('change',async e=>{
 const f=e.target.files[0];if(!f)return;
 try{const data=JSON.parse(await f.text());
   if(!data||!Array.isArray(data.walls)||!Array.isArray(data.rooms))throw new Error('bad format');
   pushUndo();project=Object.assign(blankProject(),data);
   project.settings=Object.assign(blankProject().settings,data.settings||{});
   project.openings=data.openings||[];project.objects=data.objects||[];
   selected=null;syncSettingsUI();fitPlan();rebuild3D();renderProps();autosave();
   setStatus('Opened “'+project.name+'”.');
 }catch(err){setStatus('That file is not a HousePlan Studio project (.house.json).');}
 e.target.value='';
});
$('#newBtn').onclick=()=>{if(!confirm('Start a new blank plan? Download your project file first if you want to keep this one.'))return;
 pushUndo();project=blankProject();selected=null;syncSettingsUI();setLevel(1);fitPlan();afterChange('Blank plan. Draw rooms, then walls around them.');};
$('#sampleBtn').onclick=()=>{pushUndo();sampleProject();selected=null;syncSettingsUI();setLevel(1);fitPlan();afterChange('Sample house loaded.');};
$('#exportPng').onclick=()=>{renderer.render(scene,camera);
 renderer.domElement.toBlob(b=>{download(b,safeName()+'-3d.png');setStatus('3D image downloaded.');});};
$('#exportGlb').onclick=()=>{
 rebuild3D();
 new GLTFExporter().parse(houseGroup,
  result=>{download(new Blob([result],{type:'model/gltf-binary'}),safeName()+'.glb');
    setStatus('3D model downloaded. Open vr.html and upload this .glb to walk through it in VR.');},
  err=>setStatus('GLB export failed: '+err.message),
  {binary:true});
};

/* ---------- 3D generation ---------- */
const host=$('#threeHost');
const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.xr.enabled=true;
host.appendChild(renderer.domElement);
const scene=new THREE.Scene();scene.background=new THREE.Color(0xbfe0ee);
scene.fog=new THREE.Fog(0xbfe0ee,180,420);
const camera=new THREE.PerspectiveCamera(50,1,.1,1000);camera.position.set(48,42,58);
const rig=new THREE.Group();rig.add(camera);scene.add(rig);
const controls=new OrbitControls(camera,renderer.domElement);
controls.enableDamping=true;controls.maxPolarAngle=Math.PI*.495;controls.target.set(0,4,0);
scene.add(new THREE.HemisphereLight(0xffffff,0x8a9a7a,.95));
const sun=new THREE.DirectionalLight(0xfff2dd,2.1);sun.position.set(60,90,40);
sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
sun.shadow.camera.left=-80;sun.shadow.camera.right=80;sun.shadow.camera.top=80;sun.shadow.camera.bottom=-80;
scene.add(sun);
const ground=new THREE.Mesh(new THREE.CircleGeometry(220,48),
 new THREE.MeshStandardMaterial({color:0x7fae62,roughness:1}));
ground.rotation.x=-Math.PI/2;ground.position.y=-.06;ground.receiveShadow=true;scene.add(ground);
let houseGroup=new THREE.Group();scene.add(houseGroup);

const mat=(c,r=.85)=>new THREE.MeshStandardMaterial({color:new THREE.Color(c),roughness:r});
function box(parent,w,h,d,x,y,z,color,ry=0){
 const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),typeof color==='string'?mat(color):color);
 m.position.set(x,y,z);m.rotation.y=ry;m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function bounds(){
 const pts=[];project.walls.forEach(w=>pts.push([w.x1,w.y1],[w.x2,w.y2]));
 project.rooms.forEach(r=>pts.push([r.x,r.y],[r.x+r.w,r.y+r.h]));
 if(!pts.length)return{minX:-20,maxX:20,minY:-14,maxY:14};
 return{minX:Math.min(...pts.map(p=>p[0])),maxX:Math.max(...pts.map(p=>p[0])),
        minY:Math.min(...pts.map(p=>p[1])),maxY:Math.max(...pts.map(p=>p[1]))};
}
function rebuild3D(){
 scene.remove(houseGroup);
 houseGroup.traverse(o=>{if(o.geometry)o.geometry.dispose();});
 houseGroup=new THREE.Group();houseGroup.name=project.name;scene.add(houseGroup);
 const H=project.settings.wallHeight, levels=[...new Set([...project.walls,...project.rooms].map(i=>i.level))].sort();
 const maxLevel=Math.max(1,...levels);
 // floor slabs + room floors
 for(const rm of project.rooms){
   const y=(rm.level-1)*H;
   box(houseGroup,rm.w,.25,rm.h,rm.x+rm.w/2,y+.12,rm.y+rm.h/2,rm.color);
 }
 if(!project.rooms.length){const b=bounds();
   box(houseGroup,b.maxX-b.minX,.25,b.maxY-b.minY,(b.minX+b.maxX)/2,.12,(b.minY+b.maxY)/2,'#d8cfc0');}
 // walls with real openings cut as segments + lintels/sills
 for(const w of project.walls){
   const L=wallLen(w);if(L<.1)continue;
   const ang=Math.atan2(w.y2-w.y1,w.x2-w.x1), y0=(w.level-1)*H;
   const ops=project.openings.filter(o=>o.wallId===w.id)
     .map(o=>({...o,a:clamp(o.t*L-o.width/2,0,L),b:clamp(o.t*L+o.width/2,0,L)}))
     .sort((a,b)=>a.a-b.a);
   const seg=(a,b,yBot,yTop)=>{
     if(b-a<.03||yTop-yBot<.03)return;
     const mid=(a+b)/2,cx=w.x1+Math.cos(ang)*mid,cz=w.y1+Math.sin(ang)*mid;
     box(houseGroup,b-a,yTop-yBot,w.thickness,cx,y0+(yBot+yTop)/2,cz,w.color||project.settings.wallColor,-ang);
   };
   let cursor=0;
   for(const o of ops){
     seg(cursor,o.a,0,H);
     seg(o.a,o.b,0,o.sill);                       // below window
     seg(o.a,o.b,o.sill+o.height,H);              // lintel
     cursor=Math.max(cursor,o.b);
     // glass / door leaf
     const mid=(o.a+o.b)/2,cx=w.x1+Math.cos(ang)*mid,cz=w.y1+Math.sin(ang)*mid;
     if(o.type==='window'){
       const glass=new THREE.Mesh(new THREE.BoxGeometry(o.width,o.height,.08),
         new THREE.MeshStandardMaterial({color:0x9fd4e8,transparent:true,opacity:.45,roughness:.1,metalness:.1}));
       glass.position.set(cx,y0+o.sill+o.height/2,cz);glass.rotation.y=-ang;houseGroup.add(glass);
       box(houseGroup,o.width,.18,w.thickness+.12,cx,y0+o.sill,cz,'#ffffff',-ang);
       box(houseGroup,o.width,.18,w.thickness+.12,cx,y0+o.sill+o.height,cz,'#ffffff',-ang);
     } else {
       // door leaf, hinged at one side, ajar
       const hinge=new THREE.Group();
       const hx=w.x1+Math.cos(ang)*o.a,hz=w.y1+Math.sin(ang)*o.a;
       hinge.position.set(hx,y0,hz);hinge.rotation.y=-ang-.7;
       box(hinge,o.width-.15,o.height,.14,(o.width-.15)/2,o.height/2,0,'#8a5a3b');
       const knob=new THREE.Mesh(new THREE.SphereGeometry(.14,12,10),mat('#c9a227',.35));
       knob.position.set(o.width-.55,3.2,.16);hinge.add(knob);houseGroup.add(hinge);
     }
   }
   seg(cursor,L,0,H);
 }
 for(const o of project.objects)buildObject(o,H);
 buildRoof(H,maxLevel);
}
function buildObject(o,H){
 const g=new THREE.Group(),y0=(o.level-1)*H;
 g.position.set(o.x,y0+.25,o.y);g.rotation.y=-o.rot*Math.PI/180;houseGroup.add(g);
 const c=o.color,[w,d]=[o.w,o.d];
 switch(o.type){
  case 'sofa': box(g,w,1.5,d,0,.75,0,c);box(g,w,1.6,.7,0,1.9,d/2-.35,c);
    box(g,.7,1.1,d,-w/2+.35,1.5,0,c);box(g,.7,1.1,d,w/2-.35,1.5,0,c);break;
  case 'bed': box(g,w,1.4,d,0,.7,0,'#8a6a4f');box(g,w-.3,.7,d-.3,0,1.6,0,c);
    box(g,w*.8,.45,1.3,0,2,-d/2+1,'#ffffff');box(g,w,3,.35,0,1.5,-d/2,c);break;
  case 'table': box(g,w,.25,d,0,2.4,0,c);
    for(const sx of[-1,1])for(const sz of[-1,1])box(g,.3,2.4,.3,sx*(w/2-.4),1.2,sz*(d/2-.4),c);break;
  case 'desk': box(g,w,.25,d,0,2.4,0,c);box(g,1.6,2.3,d-.3,-w/2+.9,1.15,0,c);box(g,.3,2.4,.3,w/2-.3,1.2,0,c);break;
  case 'counter': case 'island': box(g,w,2.9,d,0,1.45,0,c);box(g,w+.25,.22,d+.25,0,3,0,'#6d6257');break;
  case 'fridge': box(g,w,6,d,0,3,0,c);box(g,w-.2,.1,.1,0,4,d/2+.03,'#8b929e');break;
  case 'stove': box(g,w,3,d,0,1.5,0,c);box(g,w-.3,.12,d-.3,0,3.05,0,'#22262c');break;
  case 'toilet': {const bowl=new THREE.Mesh(new THREE.CylinderGeometry(.75,.55,1.4,18),mat(c,.4));
    bowl.position.set(0,.7,.2);bowl.castShadow=true;g.add(bowl);box(g,w,2.4,.6,0,1.6,-d/2+.3,c);break;}
  case 'tub': box(g,w,1.9,d,0,.95,0,c);box(g,w-.5,.25,d-.5,0,1.85,0,'#a8d4e2');break;
  case 'shower': {const glass=new THREE.Mesh(new THREE.BoxGeometry(w,7,d),
    new THREE.MeshStandardMaterial({color:0xaed8e6,transparent:true,opacity:.35,roughness:.1}));
    glass.position.y=3.5;g.add(glass);box(g,w,.3,d,0,.15,0,'#e8eef0');break;}
  case 'stairs': for(let i=0;i<10;i++)box(g,w,.55,d/10,0,.3+i*.62,-d/2+d/20+i*d/10,c);break;
  case 'car': box(g,w,1.9,d,0,1.5,0,c);box(g,w-.7,1.7,d*.48,0,3.1,-.4,'#2e3a44');
    for(const sx of[-1,1])for(const sz of[-1,1]){
      const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.95,.95,.6,20),mat('#1c1e22',.9));
      wheel.rotation.z=Math.PI/2;wheel.position.set(sx*(w/2-.2),.95,sz*(d/2-2));wheel.castShadow=true;g.add(wheel);}break;
  case 'tree': {const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.35,.5,4.5,10),mat('#6d4c33'));
    trunk.position.y=2.25;trunk.castShadow=true;g.add(trunk);
    const top=new THREE.Mesh(new THREE.SphereGeometry(3.1,18,14),mat(c,1));
    top.position.y=7.2;top.castShadow=true;g.add(top);break;}
  default: box(g,w,2.5,d,0,1.25,0,c);
 }
}
function buildRoof(H,maxLevel){
 const type=project.settings.roofType;if(type==='none')return;
 const b=bounds(),w=b.maxX-b.minX+3,d=b.maxY-b.minY+3;
 const cx=(b.minX+b.maxX)/2,cz=(b.minY+b.maxY)/2,yTop=maxLevel*H,rh=project.settings.roofHeight;
 const color=project.settings.roofColor;
 if(type==='flat'){box(houseGroup,w,.7,d,cx,yTop+.35,cz,color);return;}
 if(type==='hip'){
   const cone=new THREE.Mesh(new THREE.ConeGeometry(1,rh,4),mat(color,.95));
   cone.scale.set(w/Math.SQRT2,1,d/Math.SQRT2);cone.rotation.y=Math.PI/4;
   cone.position.set(cx,yTop+rh/2,cz);cone.castShadow=true;houseGroup.add(cone);return;
 }
 // gable: two sloped slabs + triangle ends, ridge along the longer axis
 const alongX=w>=d, span=alongX?d:w, len=alongX?w:d;
 const slope=Math.hypot(span/2,rh), pitch=Math.atan2(rh,span/2);
 for(const s of[-1,1]){
   const slab=box(houseGroup,alongX?len:slope,.35,alongX?slope:len,0,0,0,color);
   if(alongX){slab.position.set(cx,yTop+rh/2,cz+s*span/4);slab.rotation.x=s*pitch;}
   else{slab.position.set(cx+s*span/4,yTop+rh/2,cz);slab.rotation.z=-s*pitch;}
 }
 const shape=new THREE.Shape();shape.moveTo(-span/2,0);shape.lineTo(span/2,0);shape.lineTo(0,rh);shape.closePath();
 for(const s of[-1,1]){
   const tri=new THREE.Mesh(new THREE.ShapeGeometry(shape),
     new THREE.MeshStandardMaterial({color:new THREE.Color(project.settings.wallColor),side:THREE.DoubleSide,roughness:.9}));
   if(alongX){tri.position.set(cx+s*(len/2-1.5),yTop,cz);tri.rotation.y=Math.PI/2;}
   else{tri.position.set(cx,yTop,cz+s*(len/2-1.5));}
   tri.castShadow=true;houseGroup.add(tri);
 }
}
function resize3D(){const r=host.getBoundingClientRect();if(r.width<10)return;
 renderer.setSize(r.width,r.height);camera.aspect=r.width/r.height;camera.updateProjectionMatrix();}
renderer.setAnimationLoop(()=>{controls.update();renderer.render(scene,camera);});

/* Enter VR right from the designer (full upload viewer is vr.html) */
$('#enterVrBtn').onclick=async()=>{
 if(!navigator.xr){setStatus('WebXR is not available in this browser. Open this page in the Meta Quest Browser, or use the VR viewer page.');return;}
 try{
   const ok=await navigator.xr.isSessionSupported('immersive-vr');
   if(!ok){setStatus('No VR headset found. Open this page in the Meta Quest Browser to enter VR.');return;}
   // scale feet -> meters and drop the camera at standing height inside the plan
   houseGroup.scale.setScalar(.3048);ground.scale.setScalar(.3048);
   rig.position.set(0,0,6);camera.position.set(0,1.6,0);controls.enabled=false;
   const session=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor','bounded-floor']});
   await renderer.xr.setSession(session);
   session.addEventListener('end',()=>{
     houseGroup.scale.setScalar(1);ground.scale.setScalar(1);
     rig.position.set(0,0,0);camera.position.set(48,42,58);controls.enabled=true;});
 }catch(e){setStatus('Could not start VR: '+e.message);}
};

/* ---------- Init ---------- */
try{const saved=localStorage.getItem('houseplan-autosave');
  if(saved){project=JSON.parse(saved);}else sampleProject();
}catch(e){sampleProject();}
syncSettingsUI();renderProps();
new ResizeObserver(()=>{resizeCanvas();resize3D();}).observe($('#panes'));
addEventListener('resize',()=>{resizeCanvas();resize3D();});
requestAnimationFrame(()=>{resizeCanvas();resize3D();fitPlan();rebuild3D();});
