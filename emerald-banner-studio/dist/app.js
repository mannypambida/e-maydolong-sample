'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const canvas = $('preview');
  const ctx = canvas.getContext('2d');
  const imageCache = new Map();
  const objectURLs = new Set();
  const undoStack = [], redoStack = [];
  const clone = value => JSON.parse(JSON.stringify(value));
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const numeric = (value, fallback) => Number.isFinite(Number(value)) && value !== '' ? Number(value) : fallback;
  const id = () => window.crypto?.randomUUID?.() || `text-${Date.now()}-${Math.random()}`;
  let state = initialState();
  let selectedId = state.texts[0].id;
  let activeTab = 'canvas';
  let textBounds = [];
  let drag = null;
  let previewFrame = 0;
  let toastTimer;
  let uploadSequence = 0;
  let exporting = false;

  function initialState() {
    return { width:1920, height:240, background:'#0f5132', transparent:false,
      photo:{src:'assets/maydolong-panorama.jpg',name:'Maydolong panorama',fit:'cover',zoom:1,x:50,y:50},
      texts:[{id:id(),content:'Maanyag Maydolong',font:'Georgia',size:64,color:'#e7d19b',bold:false,italic:true,shadow:true,align:'center',x:74,y:50}]
    };
  }
  function selected() { return state.texts.find(text => text.id === selectedId); }
  function toast(message, error=false) {
    clearTimeout(toastTimer);
    $('toast').textContent = message;
    $('toast').classList.toggle('error',error);
    $('toast').hidden = false;
    toastTimer = setTimeout(() => { $('toast').hidden = true; },error?6500:3500);
  }
  function record(before) {
    if (JSON.stringify(before) === JSON.stringify(state)) return;
    undoStack.push(before);
    if (undoStack.length > 50) undoStack.shift();
    redoStack.length = 0;
    syncHistory();
  }
  function transact(change) {
    const before = clone(state);
    change(); record(before); sync(); scheduleRender();
  }
  function syncHistory() { $('undo').disabled = !undoStack.length; $('redo').disabled = !redoStack.length; }
  function restore(next) {
    state = next;
    if (!selected()) selectedId = state.texts.at(-1)?.id || null;
    sync(); scheduleRender();
  }
  function undo() { if (undoStack.length) { redoStack.push(clone(state)); restore(undoStack.pop()); } }
  function redo() { if (redoStack.length) { undoStack.push(clone(state)); restore(redoStack.pop()); } }
  function setTab(tab, focus=false) {
    activeTab = tab;
    document.querySelectorAll('[data-tab]').forEach(button => {
      const current = button.dataset.tab === tab;
      button.setAttribute('aria-selected',String(current));
      button.tabIndex = current ? 0 : -1;
      $('panel-'+button.dataset.tab).hidden = !current;
      if (current && focus) button.focus();
    });
    $('canvas-hint').innerHTML = tab === 'image'
      ? '<svg><use href="#i-move"/></svg>Drag the image to adjust its framing.'
      : '<svg><use href="#i-move"/></svg>Click text to select it. Drag to make it yours.';
    syncLayers(); scheduleRender();
  }
  function bindLive(elementId, setter, update=()=>{}) {
    const element = $(elementId);
    let before = null;
    element.addEventListener('input', () => {
      if (!before) before = clone(state);
      setter(element); update(); scheduleRender(); syncLayers();
    });
    const finish = () => { if (before) { record(before); before = null; sync(); } };
    element.addEventListener('change',finish);
    element.addEventListener('blur',finish);
  }
  function photoRect(image, photo, width=state.width, height=state.height) {
    if (photo.fit === 'stretch') return {x:0,y:0,width,height};
    const base = photo.fit === 'contain' ? Math.min(width/image.naturalWidth,height/image.naturalHeight) : Math.max(width/image.naturalWidth,height/image.naturalHeight);
    const w = image.naturalWidth*base*photo.zoom, h = image.naturalHeight*base*photo.zoom;
    return {x:(width-w)*photo.x/100,y:(height-h)*photo.y/100,width:w,height:h};
  }
  function textFont(text) { return `${text.italic?'italic ':''}${text.bold?'700 ':'400 '}${text.size}px "${text.font}"`; }
  function measureText(context, text, width, height) {
    context.font = textFont(text);
    const lines = text.content.split('\n');
    const lineHeight = text.size*1.2;
    const lineWidths = lines.map(line => context.measureText(line).width);
    const w = Math.max(0,...lineWidths), h = lines.length*lineHeight;
    const anchorX = width*text.x/100, anchorY = height*text.y/100;
    const x = text.align === 'left' ? anchorX : text.align === 'right' ? anchorX-w : anchorX-w/2;
    return {id:text.id,x,y:anchorY-h/2,width:w,height:h,anchorX,anchorY,lineHeight,lines};
  }
  function draw(context, width, height, {selection=false,jpeg=false}={}) {
    context.clearRect(0,0,width,height);
    if (!state.transparent || jpeg) { context.fillStyle = state.background; context.fillRect(0,0,width,height); }
    const image = state.photo && imageCache.get(state.photo.src);
    if (image) {
      const rect = photoRect(image,state.photo,width,height);
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(image,rect.x,rect.y,rect.width,rect.height);
    }
    const bounds = [];
    state.texts.forEach(text => {
      context.save();
      const box = measureText(context,text,width,height);
      bounds.push(box);
      context.fillStyle = text.color;
      context.textAlign = text.align;
      context.textBaseline = 'middle';
      if (text.shadow) { context.shadowColor = '#00190be0'; context.shadowBlur = text.size*.1; context.shadowOffsetX = text.size*.025; context.shadowOffsetY = text.size*.055; }
      box.lines.forEach((line,index) => context.fillText(line,box.anchorX,box.y+box.lineHeight*(index+.5)));
      context.restore();
      if (selection && text.id === selectedId && activeTab !== 'image') {
        context.save();
        const scale = canvas.width/state.width;
        const padding = 7/scale, corner = 5/scale;
        context.strokeStyle = '#e7d19b'; context.lineWidth = 1/scale;
        context.setLineDash([5/scale,4/scale]);
        context.strokeRect(box.x-padding,box.y-padding,box.width+padding*2,box.height+padding*2);
        context.setLineDash([]); context.fillStyle = '#fff';
        [[box.x-padding,box.y-padding],[box.x+box.width+padding,box.y-padding],[box.x-padding,box.y+box.height+padding],[box.x+box.width+padding,box.y+box.height+padding]].forEach(([x,y]) => { context.fillRect(x-corner/2,y-corner/2,corner,corner); context.strokeRect(x-corner/2,y-corner/2,corner,corner); });
        context.restore();
      }
    });
    return bounds;
  }
  function scheduleRender() {
    if (previewFrame) return;
    previewFrame = requestAnimationFrame(() => { previewFrame=0; render(); });
  }
  function render() {
    const stage = $('preview-stage');
    const viewScale = Math.min((stage.clientWidth-54)/state.width,(stage.clientHeight-90)/state.height,1);
    const displayWidth = Math.max(1,state.width*viewScale), displayHeight = Math.max(1,state.height*viewScale);
    const pixelRatio = Math.min(window.devicePixelRatio||1,2);
    const physicalWidth = Math.max(1,Math.round(displayWidth*pixelRatio));
    const physicalHeight = Math.max(1,Math.round(displayHeight*pixelRatio));
    canvas.style.width = displayWidth+'px'; canvas.style.height = displayHeight+'px';
    if (canvas.width!==physicalWidth || canvas.height!==physicalHeight) { canvas.width=physicalWidth; canvas.height=physicalHeight; }
    ctx.setTransform(canvas.width/state.width,0,0,canvas.height/state.height,0,0);
    textBounds = draw(ctx,state.width,state.height,{selection:true});
    $('preview-scale').textContent = `${Math.round(viewScale*100)}% · Fit`;
    canvas.style.cursor = activeTab === 'image' && state.photo ? 'grab' : 'default';
  }
  function sync() {
    $('canvas-width').value = state.width; $('canvas-height').value = state.height;
    const matchingPreset = [...$('preset').options].find(option => option.value===`${state.width},${state.height}`);
    $('preset').value = matchingPreset?.value || 'custom';
    $('background-color').value = state.background;
    $('background-value').textContent = state.background.toUpperCase();
    $('transparent-background').checked = state.transparent;
    $('dimensions-badge').textContent = `${state.width} × ${state.height} px`;
    $('canvas-summary').textContent = `${state.width} × ${state.height} px · ${state.transparent?'Transparent canvas':state.width/state.height>5?'Header':state.width>state.height?'Landscape':'Portrait / square'}`;
    $('export-summary').textContent = `${state.width} × ${state.height} pixels · Exact download dimensions`;
    $('image-file').hidden = !state.photo;
    if (state.photo) {
      $('image-file-name').textContent = state.photo.name;
      $('image-file-name').title = state.photo.name;
      $('image-fit').value = state.photo.fit;
      $('image-zoom').value = Math.round(state.photo.zoom*100);
      $('image-x').value = state.photo.x; $('image-y').value = state.photo.y;
    }
    ['image-fit','image-zoom','image-x','image-y','center-image'].forEach(key => { $(key).disabled = !state.photo; });
    syncPhotoOutputs(); syncText(); syncLayers(); syncHistory();
  }
  function syncPhotoOutputs() {
    $('image-zoom-value').textContent = `${Math.round((state.photo?.zoom||1)*100)}%`;
    $('image-x-value').textContent = `${Math.round(state.photo?.x||0)}%`;
    $('image-y-value').textContent = `${Math.round(state.photo?.y||0)}%`;
  }
  function syncText() {
    const text = selected();
    $('text-empty').hidden = !!text; $('text-settings').hidden = !text;
    if (!text) return;
    $('text-content').value = text.content; $('text-font').value = text.font;
    $('text-size').value = text.size; $('text-color').value = text.color;
    $('text-x').value = Math.round(text.x*10)/10; $('text-y').value = Math.round(text.y*10)/10;
    $('text-bold').setAttribute('aria-pressed',String(text.bold));
    $('text-italic').setAttribute('aria-pressed',String(text.italic));
    $('text-shadow').checked = text.shadow;
    document.querySelectorAll('[data-align]').forEach(button => button.setAttribute('aria-pressed',String(button.dataset.align === text.align)));
  }
  function syncLayers() {
    const list = $('layers-list'); list.replaceChildren();
    [...state.texts].reverse().forEach((text,index) => {
      const button = layerButton('i-type',text.content.trim()||'Empty text',`${text.size} px · Text layer`,text.id===selectedId && activeTab!=='image');
      button.dataset.layerId = text.id;
      button.addEventListener('click',() => { selectedId=text.id; setTab('text'); syncText(); });
      button.title = 'Select text. Double-click to bring to front.';
      button.addEventListener('dblclick',() => transact(() => { state.texts = state.texts.filter(item => item.id !== text.id).concat(text); }));
      list.append(button);
    });
    if (state.photo) {
      const button = layerButton('i-image',state.photo.name,'Background image',activeTab==='image');
      button.addEventListener('click',() => setTab('image')); list.append(button);
    }
    $('layer-count').textContent = String(state.texts.length+(state.photo?1:0));
  }
  function layerButton(icon,name,description,selected) {
    const button=document.createElement('button'); button.type='button'; button.className='layer-button'+(selected?' selected':''); button.setAttribute('aria-pressed',String(selected));
    const iconSpan=document.createElement('span'); iconSpan.className='layer-icon'; iconSpan.innerHTML=`<svg><use href="#${icon}"/></svg>`;
    const content=document.createElement('span'), title=document.createElement('span'), detail=document.createElement('span');
    title.className='layer-name'; title.textContent=name; detail.className='layer-description'; detail.textContent=description;
    content.append(title,detail); button.append(iconSpan,content); return button;
  }
  function setDimensions(width,height) {
    if (!Number.isInteger(width) || !Number.isInteger(height) || width<32 || height<32 || width>8192 || height>8192 || width*height>32000000) {
      toast('Use whole numbers from 32 to 8192 px, with a maximum of 32 megapixels.',true); sync(); return;
    }
    transact(() => { state.width=width; state.height=height; });
  }
  function addText() {
    if (state.texts.length>=30) { toast('This canvas supports up to 30 text layers.',true); return; }
    transact(() => {
      const text={id:id(),content:'Your text here',font:'Georgia',size:Math.max(16,Math.round(state.height*.24)),color:'#e7d19b',bold:false,italic:false,shadow:true,align:'center',x:50,y:50};
      state.texts.push(text); selectedId=text.id;
    });
    setTab('text'); $('text-content').focus(); $('text-content').select();
  }
  function deleteText() { if (selected()) transact(() => { state.texts=state.texts.filter(text=>text.id!==selectedId); selectedId=state.texts.at(-1)?.id||null; }); }
  function loadImage(src) {
    if (imageCache.has(src)) return Promise.resolve(imageCache.get(src));
    return new Promise((resolve,reject) => {
      const image=new Image();
      image.onload=()=>{imageCache.set(src,image);resolve(image);};
      image.onerror=()=>reject(new Error('The image could not be opened. Try a JPG, PNG, or WebP file.'));
      image.src=src;
    });
  }
  async function upload(file) {
    if (!file) return;
    if (!['image/png','image/jpeg','image/webp','image/avif'].includes(file.type)) { toast('Please choose a JPG, PNG, WebP, or AVIF image.',true); return; }
    if (file.size>40*1024*1024) { toast('Please choose an image smaller than 40 MB.',true); return; }
    const sequence=++uploadSequence;
    const url=URL.createObjectURL(file); objectURLs.add(url);
    try {
      const image=await loadImage(url);
      if (sequence!==uploadSequence) { imageCache.delete(url); URL.revokeObjectURL(url); objectURLs.delete(url); return; }
      if (image.naturalWidth*image.naturalHeight>80000000) throw new Error('This image is very large. Resize it below 80 megapixels and try again.');
      transact(()=>{state.photo={src:url,name:file.name,fit:'cover',zoom:1,x:50,y:50};});
      setTab('image');
      toast(`${file.name} added. Your canvas dimensions are unchanged.`);
    } catch(error) { imageCache.delete(url); URL.revokeObjectURL(url); objectURLs.delete(url); toast(error.message,true); }
  }
  function pointerPosition(event) {
    const box=canvas.getBoundingClientRect();
    return {x:(event.clientX-box.left)*state.width/box.width,y:(event.clientY-box.top)*state.height/box.height};
  }
  function findText(position) {
    const tolerance=8*state.width/canvas.getBoundingClientRect().width;
    return [...textBounds].reverse().find(box => position.x>=box.x-tolerance && position.x<=box.x+box.width+tolerance && position.y>=box.y-tolerance && position.y<=box.y+box.height+tolerance && box.width>0);
  }
  canvas.addEventListener('pointerdown',event => {
    if (event.button!==0) return;
    const position=pointerPosition(event); canvas.focus();
    if (activeTab==='image' && state.photo) {
      const image=imageCache.get(state.photo.src);
      if (!image || state.photo.fit==='stretch') return;
      drag={type:'photo',before:clone(state),start:position,x:state.photo.x,y:state.photo.y,rect:photoRect(image,state.photo)};
    } else {
      const hit=findText(position);
      if (!hit) {selectedId=null;syncText();syncLayers();scheduleRender();return;}
      selectedId=hit.id; setTab('text'); syncText();
      const text=selected();
      drag={type:'text',before:clone(state),start:position,x:text.x,y:text.y};
    }
    canvas.setPointerCapture(event.pointerId); canvas.style.cursor='grabbing';
  });
  canvas.addEventListener('pointermove',event=>{
    const position=pointerPosition(event);
    if (!drag) { canvas.style.cursor=activeTab==='image'&&state.photo?'grab':findText(position)?'move':'default'; return; }
    const dx=position.x-drag.start.x, dy=position.y-drag.start.y;
    if (drag.type==='text' && selected()) {
      selected().x=clamp(drag.x+dx/state.width*100,0,100); selected().y=clamp(drag.y+dy/state.height*100,0,100); syncText();
    } else if (drag.type==='photo') {
      const freeX=state.width-drag.rect.width, freeY=state.height-drag.rect.height;
      if (Math.abs(freeX)>.1) state.photo.x=clamp(drag.x+dx/freeX*100,0,100);
      if (Math.abs(freeY)>.1) state.photo.y=clamp(drag.y+dy/freeY*100,0,100);
      $('image-x').value=state.photo.x; $('image-y').value=state.photo.y; syncPhotoOutputs();
    }
    scheduleRender();
  });
  const finishDrag=()=>{if(drag){record(drag.before);drag=null;sync();scheduleRender();}};
  canvas.addEventListener('pointerup',finishDrag); canvas.addEventListener('pointercancel',finishDrag); canvas.addEventListener('lostpointercapture',finishDrag);
  canvas.addEventListener('keydown',event=>{
    if (event.key==='Delete'||event.key==='Backspace') {event.preventDefault();deleteText();return;}
    const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
    if (delta && selected()) {event.preventDefault();const step=event.shiftKey?10:1;transact(()=>{selected().x=clamp(selected().x+delta[0]*step/state.width*100,0,100);selected().y=clamp(selected().y+delta[1]*step/state.height*100,0,100);});}
  });
  document.querySelectorAll('[data-tab]').forEach(button=>{
    button.addEventListener('click',()=>setTab(button.dataset.tab));
    button.addEventListener('keydown',event=>{if(['ArrowLeft','ArrowRight'].includes(event.key)){event.preventDefault();const tabs=['canvas','image','text'];setTab(tabs[(tabs.indexOf(activeTab)+(event.key==='ArrowRight'?1:2))%3],true);}});
  });
  $('undo').addEventListener('click',undo); $('redo').addEventListener('click',redo);
  document.addEventListener('keydown',event=>{
    if (!(event.ctrlKey||event.metaKey) || ['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)) return;
    if (event.key.toLowerCase()==='z') {event.preventDefault();event.shiftKey?redo():undo();}
    if (event.key.toLowerCase()==='y') {event.preventDefault();redo();}
  });
  $('preset').addEventListener('change',()=>{if($('preset').value!=='custom'){setDimensions(...$('preset').value.split(',').map(Number));}else{$('canvas-width').focus();}});
  for (const axis of ['width','height']) $('canvas-'+axis).addEventListener('change',()=>{
    let width=Number($('canvas-width').value),height=Number($('canvas-height').value);
    if($('lock-ratio').checked) {if(axis==='width')height=Math.round(width*state.height/state.width);else width=Math.round(height*state.width/state.height);}
    setDimensions(width,height);
  });
  bindLive('background-color',element=>{state.background=element.value;},()=>{$('background-value').textContent=state.background.toUpperCase();});
  $('transparent-background').addEventListener('change',()=>transact(()=>{state.transparent=$('transparent-background').checked;}));
  document.querySelectorAll('[data-background]').forEach(button=>button.addEventListener('click',()=>transact(()=>{state.background=button.dataset.background;state.transparent=false;})));
  ['upload-button','replace-image'].forEach(key=>$(key).addEventListener('click',()=>$('image-upload').click()));
  $('image-upload').addEventListener('change',event=>{upload(event.target.files[0]);event.target.value='';});
  $('remove-image').addEventListener('click',()=>{uploadSequence++;transact(()=>{state.photo=null;});});
  $('image-fit').addEventListener('change',()=>{if(state.photo)transact(()=>{state.photo.fit=$('image-fit').value;state.photo.zoom=1;});});
  bindLive('image-zoom',element=>{if(state.photo)state.photo.zoom=Number(element.value)/100;},syncPhotoOutputs);
  bindLive('image-x',element=>{if(state.photo)state.photo.x=Number(element.value);},syncPhotoOutputs);
  bindLive('image-y',element=>{if(state.photo)state.photo.y=Number(element.value);},syncPhotoOutputs);
  $('center-image').addEventListener('click',()=>{if(state.photo)transact(()=>{state.photo.zoom=1;state.photo.x=50;state.photo.y=50;});});
  $('add-text').addEventListener('click',addText);
  bindLive('text-content',element=>{if(selected())selected().content=element.value;});
  $('text-font').addEventListener('change',()=>{if(selected())transact(()=>{selected().font=$('text-font').value;});});
  for(const [key,property,min,max] of [['text-size','size',6,2000],['text-x','x',0,100],['text-y','y',0,100]]) bindLive(key,element=>{if(selected())selected()[property]=clamp(numeric(element.value,selected()[property]),min,max);});
  bindLive('text-color',element=>{if(selected())selected().color=element.value;});
  ['bold','italic','shadow'].forEach(property=>$('text-'+property).addEventListener('click',()=>{if(selected())transact(()=>{selected()[property]=!selected()[property];});}));
  document.querySelectorAll('[data-align]').forEach(button=>button.addEventListener('click',()=>{if(selected())transact(()=>{selected().align=button.dataset.align;});}));
  document.querySelectorAll('[data-position]').forEach(button=>button.addEventListener('click',()=>{if(selected())transact(()=>{const [x,y]=button.dataset.position.split(',').map(Number);selected().x=x;selected().y=y;selected().align=x<50?'left':x>50?'right':'center';});}));
  $('delete-text').addEventListener('click',deleteText);
  $('duplicate-text').addEventListener('click',()=>{if(selected()&&state.texts.length<30)transact(()=>{const text=clone(selected());text.id=id();text.x=clamp(text.x+3,0,100);text.y=clamp(text.y+8,0,100);state.texts.push(text);selectedId=text.id;});});
  $('reset-project').addEventListener('click',()=>{uploadSequence++;transact(()=>{state=initialState();selectedId=state.texts[0].id;});setTab('canvas');toast('Fresh canvas ready. You can undo this change.');});
  let dropDepth=0;
  document.addEventListener('dragenter',event=>{if(event.dataTransfer?.types.includes('Files')){event.preventDefault();dropDepth++;$('drop-overlay').hidden=false;}});
  document.addEventListener('dragover',event=>{if(event.dataTransfer?.types.includes('Files')){event.preventDefault();event.dataTransfer.dropEffect='copy';}});
  document.addEventListener('dragleave',event=>{event.preventDefault();if(--dropDepth<=0){dropDepth=0;$('drop-overlay').hidden=true;}});
  document.addEventListener('drop',event=>{event.preventDefault();dropDepth=0;$('drop-overlay').hidden=true;if(event.dataTransfer?.files.length)upload(event.dataTransfer.files[0]);});
  $('export-open').addEventListener('click',()=>{sync();$('export-dialog').showModal();});
  $('export-dialog').addEventListener('click',event=>{if(event.target===$('export-dialog')){const rect=event.target.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)event.target.close();}});
  $('export-format').addEventListener('change',()=>{const jpeg=$('export-format').value==='jpeg';$('quality-control').hidden=!jpeg;$('download-image').querySelector('span').textContent=jpeg?'Download JPG':'Download PNG';});
  $('export-quality').addEventListener('input',()=>{$('export-quality-value').textContent=$('export-quality').value+'%';});
  $('export-dialog').querySelector('form').addEventListener('submit',event=>{if(event.submitter?.classList.contains('icon-button'))return;event.preventDefault();});
  $('download-image').addEventListener('click',async()=>{
    if(exporting)return;
    exporting=true;const button=$('download-image');button.disabled=true;
    try{
      if(state.photo&&!imageCache.has(state.photo.src))await loadImage(state.photo.src);
      const output=document.createElement('canvas');output.width=state.width;output.height=state.height;
      const outCtx=output.getContext('2d');if(!outCtx)throw new Error('The browser could not create this canvas. Try smaller dimensions.');
      const jpeg=$('export-format').value==='jpeg';
      draw(outCtx,output.width,output.height,{jpeg});
      const blob=await new Promise(resolve=>output.toBlob(resolve,jpeg?'image/jpeg':'image/png',Number($('export-quality').value)/100));
      if(!blob)throw new Error('This image could not be exported. Try smaller canvas dimensions.');
      const safeName=($('export-name').value.trim().replace(/\.(png|jpe?g)$/i,'').replace(/[<>:"/\\|?*\x00-\x1f]/g,'-').slice(0,100)||'maydolong-banner');
      const link=document.createElement('a');const url=URL.createObjectURL(blob);link.href=url;link.download=`${safeName}-${state.width}x${state.height}.${jpeg?'jpg':'png'}`;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
      $('export-dialog').close();toast(`Downloaded ${state.width} × ${state.height} ${jpeg?'JPG':'PNG'}.`);
      output.width=1;output.height=1;
    }catch(error){toast(error.message||'The export could not finish. Try smaller dimensions.',true);}finally{exporting=false;button.disabled=false;}
  });
  window.addEventListener('beforeunload',()=>{objectURLs.forEach(url=>URL.revokeObjectURL(url));});
  new ResizeObserver(scheduleRender).observe($('preview-stage'));
  sync();scheduleRender();
  loadImage(state.photo.src).then(scheduleRender).catch(()=>{toast('The sample photo could not load. Upload an image to start.',true);});
})();
