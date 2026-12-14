import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const origin = process.env.STUDIO_URL || 'http://localhost/e-maydolong/sample/emerald-banner-studio/dist/';
const browserPath = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const profile = await mkdtemp(path.join(os.tmpdir(),'emerald-studio-qa-'));
const results = path.resolve('test-results');
await mkdir(results,{recursive:true});
const downloads = await mkdtemp(path.join(os.tmpdir(),'emerald-studio-downloads-'));
const browser = spawn(browserPath,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-allow-origins=*','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'],{windowsHide:true,stdio:['ignore','ignore','pipe']});
let browserLog='';
browser.stderr.on('data',chunk=>{browserLog=(browserLog+chunk.toString()).slice(-8000);});
const delay = ms => new Promise(resolve=>setTimeout(resolve,ms));
const report = [];
const errors = [];
let ws;
let serial = 0;
const pending = new Map();
async function until(fn,label) { for(let i=0;i<120;i++){const value=await fn();if(value)return value;await delay(100);}throw new Error('Timed out: '+label); }
function command(method,params={}) {
  return new Promise((resolve,reject)=>{
    const id=++serial;
    const timeout=setTimeout(()=>{pending.delete(id);reject(new Error('CDP timeout: '+method));},20000);
    pending.set(id,{resolve:value=>{clearTimeout(timeout);resolve(value);},reject:error=>{clearTimeout(timeout);reject(error);}});
    ws.send(JSON.stringify({id,method,params}));
  });
}
async function evaluate(expression) {
  const result=await command('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});
  if(result.exceptionDetails)throw new Error(result.exceptionDetails.exception?.description||JSON.stringify(result.exceptionDetails));
  return result.result.value;
}
const click = id => evaluate(`document.getElementById(${JSON.stringify(id)}).click()`);
const change = (id,value) => evaluate(`(()=>{const el=document.getElementById(${JSON.stringify(id)});el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));})()`);
const value = id => evaluate(`document.getElementById(${JSON.stringify(id)}).value`);
function passed(message) { report.push(message); console.log('PASS '+message); }
async function exportImage(name,format='png') {
  await click('export-open'); await change('export-name',name); await change('export-format',format); await click('download-image');
  return until(async()=>{
    const files=await readdir(downloads);
    const filename=files.find(file=>file.startsWith(name+'-')&&file.endsWith(format==='jpeg'?'.jpg':'.png'));
    if(!filename)return null;
    return {filename,buffer:await readFile(path.join(downloads,filename))};
  },'image download '+name);
}
async function sampleExport(buffer,mime='image/png') {
  return evaluate(`(async()=>{const image=new Image();image.src='data:${mime};base64,${buffer.toString('base64')}';await image.decode();const c=document.createElement('canvas');c.width=image.naturalWidth;c.height=image.naturalHeight;const x=c.getContext('2d');x.drawImage(image,0,0);return{width:c.width,height:c.height,pixel:[...x.getImageData(Math.floor(c.width/2),Math.floor(c.height/2),1,1).data]};})()`);
}
try {
  browser.once('error',error=>errors.push(error.message));
  const port=await until(async()=>{try{return Number((await readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);}catch{return null;}},'Chrome DevTools');
  const targets=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  ws=new WebSocket(targets.find(target=>target.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=event=>reject(new Error(`Chrome WebSocket connection failed: ${event.message || event.error?.message || 'unknown error'}\n${browserLog}`));});
  ws.onmessage=event=>{
    const message=JSON.parse(event.data);
    if(message.id&&pending.has(message.id)){const task=pending.get(message.id);pending.delete(message.id);message.error?task.reject(new Error(message.error.message)):task.resolve(message.result);}
    else if(message.method==='Runtime.exceptionThrown')errors.push(message.params.exceptionDetails.exception?.description||message.params.exceptionDetails.text);
  };
  await command('Runtime.enable');await command('Page.enable');
  await command('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloads});
  await command('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  await command('Page.navigate',{url:origin});
  await until(()=>evaluate(`document.readyState==='complete' && !!document.getElementById('preview') && document.getElementById('layers-list').children.length===2`),'initial editor');
  await delay(700);
  assert.equal(await evaluate('document.title'),'Emerald Banner Studio');
  assert.equal(await value('canvas-width'),'1920');
  assert.equal(await evaluate(`document.documentElement.scrollWidth<=innerWidth`),true);
  passed('Editor loads with bundled sample and no horizontal overflow');
  await writeFile(path.join(results,'desktop.png'),Buffer.from((await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));

  await change('preset','1120,140');
  assert.equal(await value('canvas-height'),'140');
  const header=await exportImage('qa-header');
  assert.equal(header.buffer.readUInt32BE(16),1120);assert.equal(header.buffer.readUInt32BE(20),140);
  passed('Slim-header preset exports an actual 1120 × 140 PNG');

  await click('lock-ratio');await change('canvas-width','2240');assert.equal(await value('canvas-height'),'280');
  await click('lock-ratio');await change('canvas-width','8192');await change('canvas-height','8192');
  assert.equal(await value('canvas-height'),'280');
  passed('Proportion lock works and oversized canvas dimensions are rejected');
  await change('canvas-width','128');await change('canvas-height','64');
  await click('tab-text');await click('delete-text');
  await evaluate(`(async()=>{const c=document.createElement('canvas');c.width=64;c.height=32;const x=c.getContext('2d');x.fillStyle='#336699';x.fillRect(0,0,64,32);const blob=await new Promise(r=>c.toBlob(r));const file=new File([blob],'qa-color.png',{type:'image/png'});const data=new DataTransfer();data.items.add(file);const input=document.getElementById('image-upload');input.files=data.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await until(()=>evaluate(`document.getElementById('image-file-name').textContent==='qa-color.png'`),'uploaded image');
  const color=await exportImage('qa-color');
  assert.deepEqual(await sampleExport(color.buffer),{width:128,height:64,pixel:[51,102,153,255]});
  passed('Image upload and resize export preserve the original RGB color exactly in PNG');

  await change('image-fit','contain');await change('image-zoom','150');assert.equal(await value('image-zoom'),'150');
  await click('center-image');assert.equal(await value('image-zoom'),'100');
  passed('Image fit, zoom, and framing reset controls work');

  await click('remove-image');await click('tab-canvas');await click('transparent-background');
  const transparent=await exportImage('qa-transparent');
  assert.equal((await sampleExport(transparent.buffer)).pixel[3],0);
  const jpg=await exportImage('qa-jpg','jpeg');
  const jpgSample=await sampleExport(jpg.buffer,'image/jpeg');assert.equal(jpgSample.width,128);assert.equal(jpgSample.height,64);assert.equal(jpgSample.pixel[3],255);
  assert.ok(Math.abs(jpgSample.pixel[0]-15)<4&&Math.abs(jpgSample.pixel[1]-81)<4&&Math.abs(jpgSample.pixel[2]-50)<4);
  passed('PNG keeps empty canvas transparent; JPG uses an opaque emerald background');

  await change('canvas-width','640');await change('canvas-height','320');await click('tab-text');await click('add-text');
  await change('text-content','Move me');await change('text-size','40');
  await change('text-x','50');await change('text-y','50');await delay(100);
  const rect=await evaluate(`(()=>{const r=document.getElementById('preview').getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height};})()`);
  await command('Input.dispatchMouseEvent',{type:'mousePressed',x:rect.x+rect.width*.5,y:rect.y+rect.height*.5,button:'left',clickCount:1});
  await command('Input.dispatchMouseEvent',{type:'mouseMoved',x:rect.x+rect.width*.65,y:rect.y+rect.height*.6,button:'left',buttons:1});
  await command('Input.dispatchMouseEvent',{type:'mouseReleased',x:rect.x+rect.width*.65,y:rect.y+rect.height*.6,button:'left',clickCount:1});
  assert.ok(Math.abs(Number(await value('text-x'))-65)<.2);assert.ok(Math.abs(Number(await value('text-y'))-60)<.2);
  passed('Real pointer dragging moves text to the expected canvas coordinates');

  const beforeKeyboard=Number(await value('text-x'));
  await command('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39});
  await command('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39});
  assert.ok(Number(await value('text-x'))>beforeKeyboard);
  await click('duplicate-text');assert.equal(await evaluate(`document.querySelectorAll('[data-layer-id]').length`),2);
  await click('undo');assert.equal(await evaluate(`document.querySelectorAll('[data-layer-id]').length`),1);
  await click('redo');assert.equal(await evaluate(`document.querySelectorAll('[data-layer-id]').length`),2);
  await click('delete-text');assert.equal(await evaluate(`document.querySelectorAll('[data-layer-id]').length`),1);
  passed('Keyboard text placement, duplicate, delete, undo, and redo work');
  const textImage=await exportImage('qa-text');
  const hasText=await evaluate(`(async()=>{const im=new Image();im.src='data:image/png;base64,${textImage.buffer.toString('base64')}';await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const x=c.getContext('2d');x.drawImage(im,0,0);const pixels=x.getImageData(0,0,c.width,c.height).data;let count=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i])count++;return count>100;})()`);
  assert.equal(hasText,true);passed('Text is included in the downloaded image');

  await click('reset-project');await click('tab-text');await delay(150);
  await writeFile(path.join(results,'text-controls.png'),Buffer.from((await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
  await command('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await evaluate('scrollTo(0,0)');await delay(200);
  assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);
  const mobileCanvas=await evaluate(`(()=>{const r=document.getElementById('preview').getBoundingClientRect();return{width:r.width,left:r.left,right:r.right};})()`);
  assert.ok(mobileCanvas.width>0&&mobileCanvas.left>=0&&mobileCanvas.right<=390);
  await writeFile(path.join(results,'mobile.png'),Buffer.from((await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
  await command('Emulation.setDeviceMetricsOverride',{width:320,height:780,deviceScaleFactor:1,mobile:true});await delay(100);
  assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);
  passed('Mobile layout keeps the canvas within the screen without horizontal scrolling');
  assert.deepEqual(errors,[]);
  passed('No JavaScript runtime exceptions during the complete editing and export workflow');
  await writeFile(path.join(results,'verification.json'),JSON.stringify({date:new Date().toISOString(),origin,checks:report,errors,downloads},null,2));
  console.log(`Verified ${report.length} browser checks. Screenshots: ${results}`);
} finally {
  try{if(ws?.readyState===1)await command('Browser.close');}catch{}
  ws?.close();browser.kill();
}
