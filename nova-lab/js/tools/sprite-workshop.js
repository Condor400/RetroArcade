"use strict";

export function initSpriteWorkshop(){
const $=id=>document.getElementById(id), view=$("view"), stage=$("canvaswrap");
let ctx=null;
let source=null, sourceName="", frameIndex=0, playing=false, lastTick=0, raf=0, zoom=4, showGrid=false, checker=true;
const assets=[];let activeAssetId=null,nextAssetId=1;
let measuredFps=0,fpsFrames=0,fpsWindowStart=0,frameAccumulator=0;
const presetsKey="nova.lab.sprite.presets.v1";
const controls=["cols","rows","fw","fh","frame","speed","loop","zoom","rotation","flipX","flipY","bgColor","transparent","pixelGrid"];
const num=id=>Math.max(1,Number($(id).value)||1);
function dims(){if(!source)return {w:0,h:0,fw:0,fh:0,count:0};const cols=num("cols"),rows=num("rows"),fw=Math.max(1,Number($("fw").value)||Math.floor(source.width/cols)),fh=Math.max(1,Number($("fh").value)||Math.floor(source.height/rows));return {w:source.width,h:source.height,fw,fh,count:Math.max(1,Math.min(cols*rows,Math.floor(source.width/fw)*Math.floor(source.height/fh))) };}
function currentFrame(){const d=dims(),c=num("cols");return {sx:(frameIndex%c)*d.fw,sy:Math.floor(frameIndex/c)*d.fh,sw:d.fw,sh:d.fh};}
function setStatus(t){$("status").innerHTML=t;}
function checkerBg(){stage.style.backgroundImage=checker?"linear-gradient(45deg,#1b2a3b 25%,transparent 25%),linear-gradient(-45deg,#1b2a3b 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#1b2a3b 75%),linear-gradient(-45deg,transparent 75%,#1b2a3b 75%)":"none";stage.style.backgroundSize=checker?"24px 24px":"auto";stage.style.backgroundPosition=checker?"0 0,0 12px,12px -12px,-12px 0":"0 0";stage.style.backgroundColor=$("bgColor").value;}
function render(){checker=$("transparent").checked;showGrid=$("pixelGrid").checked;checkerBg();renderPreview();updateStats();updatePreviewDiagnostics();}
function renderPreview(){
 if(!source){view.hidden=true;$("empty").hidden=false;return;}
 $("empty").hidden=true;
 view.hidden=false;
 view.style.display="block";
 const d=dims(),f=currentFrame();
 const requestedZoom=Number($("zoom").value),rawRotation=Number($("rotation").value);
 const z=Number.isFinite(requestedZoom)&&requestedZoom>0?requestedZoom:4;
 const rot=(Number.isFinite(rawRotation)?rawRotation:0)*Math.PI/180;
 const swap=Math.abs(rot)>.01&&Math.abs(rot-Math.PI)>.01;
 const outW=Math.max(1,Number(swap?d.fh:d.fw)||1),outH=Math.max(1,Number(swap?d.fw:d.fh)||1);
 const stageW=Number(stage.clientWidth)||320,stageH=Number(stage.clientHeight)||270;
 const maxW=Math.max(80,stageW-36),maxH=Math.max(80,stageH-36);
 const fitW=maxW/outW,fitH=maxH/outH,fitScale=Math.floor(Math.min(fitW,fitH));
 const scale=Math.max(1,Math.min(z,Number.isFinite(fitScale)&&fitScale>0?fitScale:1));
 const targetW=Math.max(1,Math.round(outW*scale)),targetH=Math.max(1,Math.round(outH*scale));
 // Force finite, non-zero backing dimensions before requesting the context.
 view.width=targetW;view.height=targetH;
 if(view.width<1||view.height<1){view.width=1;view.height=1;}
 view.style.width=view.width+"px";view.style.height=view.height+"px";
 try{
  const drawCtx=view.getContext("2d",{alpha:true});
  if(!drawCtx)throw new Error("2D canvas context unavailable");
  drawCtx.clearRect(0,0,view.width,view.height);
  drawCtx.imageSmoothingEnabled=false;
  drawCtx.save();drawCtx.translate(view.width/2,view.height/2);drawCtx.rotate(rot);drawCtx.scale($("flipX").checked?-1:1,$("flipY").checked?-1:1);
  drawCtx.drawImage(source,f.sx,f.sy,f.sw,f.sh,-d.fw*scale/2,-d.fh*scale/2,d.fw*scale,d.fh*scale);drawCtx.restore();
  if(showGrid&&scale>=3){drawCtx.save();drawCtx.strokeStyle="rgba(95,205,255,.22)";drawCtx.lineWidth=1;drawCtx.beginPath();for(let x=0;x<=view.width;x+=scale){drawCtx.moveTo(x+.5,0);drawCtx.lineTo(x+.5,view.height)}for(let y=0;y<=view.height;y+=scale){drawCtx.moveTo(0,y+.5);drawCtx.lineTo(view.width,y+.5)}drawCtx.stroke();drawCtx.restore();}
  view.dataset.renderState="ok";
 }catch(err){
  view.dataset.renderState="error";
  setStatus("PREVIEW ERROR<br>"+String(err&&err.message||err));
  console.error("NOVA LAB preview render failed",err);
 }
}
function updatePreviewDiagnostics(){
 if(!source||view.dataset.renderState==="error")return;
 try{
  const rect=view.getBoundingClientRect(),css=getComputedStyle(view),g=view.getContext("2d");
  const px=g.getImageData(Math.floor(view.width/2),Math.floor(view.height/2),1,1).data;
  const visible=css.display!=="none"&&css.visibility!=="hidden"&&Number(css.opacity)>0&&rect.width>0&&rect.height>0;
  setStatus("PREVIEW DRAW OK<br>"+
   "Source: "+source.naturalWidth+" × "+source.naturalHeight+" px<br>"+
   "Frame: "+dims().fw+" × "+dims().fh+" px<br>"+
   "Target: "+view.style.width+" × "+view.style.height+"<br>"+
   "Canvas: "+view.width+" × "+view.height+" px<br>"+
   "Displayed: "+rect.width.toFixed(1)+" × "+rect.height.toFixed(1)+" px<br>"+
   "CSS: "+css.display+" / "+css.visibility+" / opacity "+css.opacity+"<br>"+
   "Center pixel RGBA: "+Array.from(px).join(", ")+"<br>"+
   "Visibility check: "+(visible?"VISIBLE":"HIDDEN OR ZERO SIZE"));
 }catch(err){setStatus("DIAGNOSTIC ERROR<br>"+String(err&&err.message||err));}
}
function updateStats(){
 if(!source){$("dim").textContent="--";$("frameStat").textContent="--";$("zoomStat").textContent="--";$("fps").textContent="--";$("exportPng").disabled=true;$("savePreset").disabled=true;return;}
 const d=dims(),swap=[90,270].includes(Number($("rotation").value)),mw=Math.max(80,stage.clientWidth-36),mh=Math.max(80,stage.clientHeight-36);
 const scale=Math.max(1,Math.min(Number($("zoom").value),Math.floor(Math.min(mw/(swap?d.fh:d.fw),mh/(swap?d.fw:d.fh)))||1));
 $("dim").textContent=d.w+" × "+d.h+" px";$("frameStat").textContent=(frameIndex+1)+" / "+d.count;$("zoomStat").textContent=scale+"×";$("fps").textContent=playing?measuredFps+" / "+num("speed")+" fps":"paused";
 $("frame").max=d.count-1;$("frame").value=frameIndex;$("frame").disabled=d.count<=1;$("exportPng").disabled=false;$("savePreset").disabled=false;
}
function renderFilmstrip(){
 const strip=$("filmstrip");strip.innerHTML="";if(!source)return;const d=dims(),max=Math.min(d.count,80),cols=num("cols");
 for(let i=0;i<max;i++){const item=document.createElement("button");item.type="button";item.className="thumb";item.dataset.frame=String(i);item.title="Frame "+(i+1);
 const c=document.createElement("canvas");c.width=d.fw;c.height=d.fh;const g=c.getContext("2d");g.imageSmoothingEnabled=false;g.drawImage(source,(i%cols)*d.fw,Math.floor(i/cols)*d.fh,d.fw,d.fh,0,0,d.fw,d.fh);
 item.append(c);item.addEventListener("click",()=>selectFrame(i));strip.append(item);}updateFilmstripSelection();
}
function updateFilmstripSelection(){for(const item of $("filmstrip").children){const selected=Number(item.dataset.frame)===frameIndex;item.classList.toggle("sel",selected);}}
function updateAssetSelect(){const select=$("assetSelect"),previous=select.value;select.innerHTML="";if(!assets.length){select.add(new Option("No assets loaded",""));select.disabled=true;return;}select.disabled=false;for(const a of assets)select.add(new Option(a.name,String(a.id)));select.value=String(activeAssetId);}
function stopPlayback(){playing=false;cancelAnimationFrame(raf);frameAccumulator=0;measuredFps=0;fpsFrames=0;fpsWindowStart=0;$("play").textContent="PLAY";}
function activateAsset(id){const a=assets.find(item=>item.id===Number(id));if(!a)return;stopPlayback();activeAssetId=a.id;source=a.image;sourceName=a.name;frameIndex=0;
 $("assetName").value=a.name.replace(/\.[^.]+$/,"");$("cols").value=1;$("rows").value=1;$("fw").value=source.naturalWidth;$("fh").value=source.naturalHeight;$("zoom").value=4;$("rotation").value=0;$("flipX").checked=false;$("flipY").checked=false;
 updateAssetSelect();renderFilmstrip();render();}
function loadImage(file){if(!file||!file.type.startsWith("image/"))return;const url=URL.createObjectURL(file),img=new Image();img.onload=()=>{URL.revokeObjectURL(url);const asset={id:nextAssetId++,name:file.name,image:img};assets.push(asset);updateAssetSelect();activateAsset(asset.id);};img.onerror=()=>{URL.revokeObjectURL(url);alert("This image could not be loaded.");};img.src=url;}
$("drop").onclick=()=>$("file").click();$("file").onchange=e=>{[...e.target.files].forEach(loadImage);e.target.value=""};$("assetSelect").onchange=e=>{if(e.target.value)activateAsset(e.target.value)};
stage.addEventListener("dragover",e=>{e.preventDefault();$("drop").classList.add("drag")});stage.addEventListener("dragleave",()=>$("drop").classList.remove("drag"));stage.addEventListener("drop",e=>{e.preventDefault();$("drop").classList.remove("drag");const f=e.dataTransfer.files[0];if(f)loadImage(f)});
$("drop").addEventListener("dragover",e=>{e.preventDefault();$("drop").classList.add("drag")});$("drop").addEventListener("dragleave",()=>$("drop").classList.remove("drag"));$("drop").addEventListener("drop",e=>{e.preventDefault();$("drop").classList.remove("drag");if(e.dataTransfer.files[0])loadImage(e.dataTransfer.files[0])});
function updateSheet(){if(!source)return;const c=num("cols"),r=num("rows");$("fw").value=Math.floor(source.width/c);$("fh").value=Math.floor(source.height/r);frameIndex=0;renderFilmstrip();render()}
$("cols").onchange=updateSheet;$("rows").onchange=updateSheet;
["fw","fh","frame","zoom","rotation","flipX","flipY","bgColor","transparent","pixelGrid"].forEach(id=>$(id).addEventListener("input",()=>{if(id==="frame"){frameIndex=Number($("frame").value);renderPreview();updateStats();updateFilmstripSelection();return;}if(id==="fw"||id==="fh")renderFilmstrip();render()}));
$("bgBtn").onclick=()=>{$("transparent").checked=true;render();$("bgBtn").classList.add("active")};$("gridBtn").onclick=()=>{$("pixelGrid").checked=!$("pixelGrid").checked;render();$("gridBtn").classList.toggle("active",$("pixelGrid").checked)};
$("fitBtn").onclick=()=>{if(!source)return;const d=dims();$("zoom").value=Math.max(1,Math.min(20,Math.floor(Math.min((stage.clientWidth-40)/d.fw,(stage.clientHeight-50)/d.fh))));render()};
$("reset").onclick=()=>{if(!source)return;$("zoom").value=4;$("rotation").value=0;$("flipX").checked=false;$("flipY").checked=false;$("bgColor").value="#101827";$("transparent").checked=true;$("pixelGrid").checked=false;render()};
function selectFrame(n){const d=dims();frameIndex=(n+d.count)%d.count;renderPreview();updateStats();updateFilmstripSelection()}
$("prev").onclick=()=>selectFrame(frameIndex-1);$("next").onclick=()=>selectFrame(frameIndex+1);
function tick(t){if(!playing)return;if(!lastTick){lastTick=t;fpsWindowStart=t;}frameAccumulator+=Math.min(250,t-lastTick);lastTick=t;const interval=1000/num("speed");let steps=0;
 while(frameAccumulator>=interval&&steps<4){frameAccumulator-=interval;steps++;const d=dims();if(frameIndex>=d.count-1&&!$("loop").checked){stopPlayback();render();return;}frameIndex=(frameIndex+1)%d.count;}
 if(steps){renderPreview();updateStats();updateFilmstripSelection();fpsFrames+=steps;}if(t-fpsWindowStart>=500){measuredFps=Math.round(fpsFrames*1000/(t-fpsWindowStart));fpsFrames=0;fpsWindowStart=t;updateStats();}raf=requestAnimationFrame(t);}
$("play").onclick=()=>{if(!source||dims().count<2)return;if(playing){stopPlayback();render()}else{playing=true;lastTick=0;frameAccumulator=0;fpsFrames=0;fpsWindowStart=0;measuredFps=0;$("play").textContent="PAUSE";updateStats();raf=requestAnimationFrame(tick)}};
function makeExportCanvas(sheet=false){const d=dims(),c=document.createElement("canvas"),g=c.getContext("2d");if(sheet){c.width=d.w;c.height=d.h;g.drawImage(source,0,0);return c}const f=currentFrame(),deg=Number($("rotation").value),swap=deg===90||deg===270;c.width=swap?d.fh:d.fw;c.height=swap?d.fw:d.fh;g.imageSmoothingEnabled=false;g.translate(c.width/2,c.height/2);g.rotate(deg*Math.PI/180);g.scale($("flipX").checked?-1:1,$("flipY").checked?-1:1);g.drawImage(source,f.sx,f.sy,f.sw,f.sh,-d.fw/2,-d.fh/2,d.fw,d.fh);return c}
function download(canvas,name){canvas.toBlob(blob=>{if(!blob)return;const a=document.createElement("a"),u=URL.createObjectURL(blob);a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)},"image/png")}
$("exportPng").onclick=()=>{if(source)download(makeExportCanvas(),"nova-sprite-"+(frameIndex+1)+".png")};
$("exportSheet").onclick=()=>{if(source)download(makeExportCanvas(true),"nova-sprite-sheet.png")};
function readPresets(){try{return JSON.parse(localStorage.getItem(presetsKey)||"{}")}catch(e){return {}}}
function refreshPresets(){const p=readPresets(),s=$("presets"),old=s.value;s.innerHTML='<option value="">Choose saved preset</option>';Object.keys(p).sort().forEach(k=>{const o=document.createElement("option");o.value=k;o.textContent=k;s.append(o)});if(p[old])s.value=old}
$("savePreset").onclick=()=>{if(!source)return;const p=readPresets(),name=($("assetName").value.trim()||"Untitled")+" · "+new Date().toLocaleString();p[name]={name:$("assetName").value,cols:$("cols").value,rows:$("rows").value,fw:$("fw").value,fh:$("fh").value,frame:frameIndex,speed:$("speed").value,loop:$("loop").checked,zoom:$("zoom").value,rotation:$("rotation").value,flipX:$("flipX").checked,flipY:$("flipY").checked,bgColor:$("bgColor").value,transparent:$("transparent").checked,pixelGrid:$("pixelGrid").checked};localStorage.setItem(presetsKey,JSON.stringify(p));refreshPresets();$("presets").value=name;setStatus("PRESET SAVED<br>LOCAL WORKSPACE")};
$("loadPreset").onclick=()=>{const p=readPresets()[$("presets").value];if(!p)return;Object.keys(p).forEach(k=>{if($(k)){if($(k).type==="checkbox")$(k).checked=p[k];else $(k).value=p[k]}});frameIndex=Number(p.frame)||0;render()};
$("deletePreset").onclick=()=>{const k=$("presets").value;if(!k)return;const p=readPresets();delete p[k];localStorage.setItem(presetsKey,JSON.stringify(p));refreshPresets()};
$("clearBtn").onclick=()=>{stopPlayback();assets.length=0;activeAssetId=null;source=null;sourceName="";frameIndex=0;updateAssetSelect();$("filmstrip").innerHTML="";setStatus("STANDALONE PREVIEW ENGINE<br>NO GAME BOOT REQUIRED");render()};
window.addEventListener("resize",()=>{if(source)render()});
refreshPresets();updateAssetSelect();checkerBg();render();
}