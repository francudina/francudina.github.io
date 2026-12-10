// A triangulated sheet keeps the photograph and typography attached to the paper.
// Integrating the bend along each column preserves its length at the binding.
export function spiralCurlPoints(width,height,progress,direction=1,columns=6,rows=22,turnAngle=2*Math.PI){
  const t=Math.max(0,Math.min(1,progress)),ease=t*t*(3-2*t);
  // Settle the curl together with the turn. A sine alone outlasts the
  // rotation near landing, bending past the flat plane and then recoiling.
  const lift=Math.sin(Math.PI*t)*(1-ease),points=[];
  for(let col=0;col<=columns;col++){
    const u=col/columns,corner=direction>0?u:1-u;
    let y=0,z=0;
    for(let row=0;row<=rows;row++){
      points[row*(columns+1)+col]=[u*width,y,z];
      if(row===rows)break;
      // The free corner leads the bend; its crest travels towards the rings.
      // Fade the curl before landing, leaving the sheet flat behind the book.
      const s=(row+.5)/rows;
      const bend=Math.max(0,Math.min(1,(s-(1-t)*.85+(corner-.5)*.24)/.42));
      const angle=turnAngle*ease+lift*1.35*bend*bend*(3-2*bend);
      y+=Math.cos(angle)*height/rows;
      z+=Math.sin(angle)*height/rows;
    }
  }
  return points;
}

// A desktop sheet bends across its width, led by the chosen free corner.
export function spreadCurlPoints(width,height,progress,direction=1,columns=22,rows=6,corner='bottom'){
  const transposed=spiralCurlPoints(height,width,progress,corner==='top'?-1:1,rows,columns,Math.PI);
  const points=[];
  for(let row=0;row<=rows;row++)for(let col=0;col<=columns;col++){
    const distance=direction>0?col:columns-col;
    const p=transposed[distance*(rows+1)+row];
    points.push([direction>0?p[1]:width-p[1],p[0],p[2]]);
  }
  return points;
}

const pagePrints=new WeakMap();
function pagePrint(page,width,height,side){
  const ratio=Math.min(window.devicePixelRatio||1,2);
  const image=page.querySelector('img');
  const gutterStyle=getComputedStyle(page.closest('.scene-book'));
  const key=[width,height,side,ratio,image.currentSrc||image.src,gutterStyle.getPropertyValue('--book-gutter-width'),document.documentElement.dataset.theme].join('|');
  const cached=pagePrints.get(page);
  if(cached?.key===key)return cached.canvas;
  // Measure visible paper in place. Hidden destinations use a direct-child
  // figure too, so image framing and padding match the real stationary page.
  const inPlace=!page.hidden&&page.getClientRects().length>0;
  const copy=inPlace?page:page.cloneNode(true);
  if(!inPlace){
    copy.querySelectorAll('.book-page-raster').forEach(n=>n.remove());
    copy.hidden=false;copy.className=side;
    copy.style.cssText=`position:absolute;left:0;top:0;width:${width}px;height:${height}px;margin:0;visibility:hidden;pointer-events:none;`;
    page.closest('.scene-book').append(copy);
  }
  try{
    const canvas=document.createElement('canvas');canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
    const ctx=canvas.getContext('2d');ctx.scale(canvas.width/width,canvas.height/height);
    const bounds=copy.getBoundingClientRect(),style=getComputedStyle(copy);
    ctx.fillStyle=style.backgroundColor;ctx.fillRect(0,0,width,height);
    // Use the same fixed-width gutter as the resting HTML paper. Bake it
    // into both faces so it stays attached to the sheet throughout the turn.
    const gutter=parseFloat(style.getPropertyValue('--book-gutter-width'))||0;
    if(gutter>0){
      const left=side==='book-left';
      const gradient=ctx.createLinearGradient(left?width:0,0,left?width-gutter:gutter,0);
      gradient.addColorStop(0,style.getPropertyValue('--book-gutter-deep').trim());
      gradient.addColorStop(.36,style.getPropertyValue('--book-gutter-soft').trim());
      gradient.addColorStop(1,style.getPropertyValue('--book-gutter-clear').trim());
      ctx.fillStyle=gradient;ctx.fillRect(left?width-gutter:0,0,gutter,height);
    }
    const photo=copy.querySelector('.scene-image'),rect=photo.getBoundingClientRect();
    const x=rect.left-bounds.left,y=rect.top-bounds.top,w=rect.width,h=rect.height;
    ctx.save();ctx.beginPath();ctx.roundRect(x,y,w,h,3);ctx.clip();
    const scale=Math.max(w/image.naturalWidth,h/image.naturalHeight);
    // Draw the full resource: srcset can density-correct naturalWidth, while
    // source rectangles for drawImage use the resource's actual pixel grid.
    const iw=image.naturalWidth*scale,ih=image.naturalHeight*scale;
    ctx.drawImage(image,x+(w-iw)/2,y+(h-ih)/2,iw,ih);
    ctx.restore();
    // DOM ranges supply real wrapping and letter positions, including letter spacing.
    const walker=document.createTreeWalker(copy.querySelector('figcaption'),NodeFilter.SHOW_TEXT);
    for(let text; (text=walker.nextNode());){
      if(!text.textContent.trim())continue;
      const font=getComputedStyle(text.parentElement);
      ctx.font=`${font.fontStyle} ${font.fontWeight} ${font.fontSize} ${font.fontFamily}`;
      ctx.fillStyle=font.color;ctx.textBaseline='alphabetic';
      if('letterSpacing' in ctx)ctx.letterSpacing=font.letterSpacing==='normal'?'0px':font.letterSpacing;
      const metrics=ctx.measureText('Mg');
      const ascent=metrics.fontBoundingBoxAscent||parseFloat(font.fontSize)*.9;
      const descent=metrics.fontBoundingBoxDescent||parseFloat(font.fontSize)*.2;
      const range=document.createRange(),lines=[];
      for(let i=0;i<text.length;i++){
        range.setStart(text,i);range.setEnd(text,i+1);
        const r=range.getBoundingClientRect();if(!r.width)continue;
        let line=lines.at(-1);
        if(!line||Math.abs(line.top-r.top)>1){line={top:r.top,left:r.left,height:r.height,text:''};lines.push(line);}
        line.text+=text.textContent[i];
      }
      for(const line of lines)ctx.fillText(line.text,line.left-bounds.left,line.top-bounds.top+(line.height-ascent-descent)/2+ascent);
    }
    pagePrints.set(page,{key,canvas});return canvas;
  }finally{if(!inPlace)copy.remove();}
}

// One indexed GPU mesh shares vertices and texture coordinates at every edge.
// This avoids independent CSS clips, antialiasing gaps and per-strip shading.
export function curlTopology(columns,rows){
  const indices=[];
  for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){
    const a=row*(columns+1)+col,b=a+1,c=a+columns+1,d=c+1;
    indices.push(a,b,c,b,d,c);
  }
  return new Uint16Array(indices);
}
export function createSpiralCurl(page,width,height,direction,{spread=false,backPage=null,corner='bottom'}={}){
  const element=document.createElement('canvas');element.className='book-curl-surface';
  const gl=element.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true,preserveDrawingBuffer:true});
  if(!gl)return null;
  const resources=[];
  function shader(type,source){
    const result=gl.createShader(type);resources.push(['Shader',result]);
    gl.shaderSource(result,source);gl.compileShader(result);
    if(!gl.getShaderParameter(result,gl.COMPILE_STATUS))throw new Error('Page surface shader could not compile');
    return result;
  }
  try{
    const program=gl.createProgram();resources.push(['Program',program]);
    gl.attachShader(program,shader(gl.VERTEX_SHADER,`
      attribute vec3 position;attribute vec2 uv;attribute float shade;
      uniform vec2 viewport;uniform vec2 origin;uniform vec2 padding;uniform float perspective;
      varying vec2 texcoord;varying float lighting;
      void main(){
        float w=1.0-position.z/perspective;
        vec2 center=vec2(2.0*(origin.x+padding.x)/viewport.x-1.0,1.0-2.0*(origin.y+padding.y)/viewport.y);
        vec2 local=vec2(2.0*(position.x-origin.x)/viewport.x,-2.0*(position.y-origin.y)/viewport.y);
        gl_Position=vec4(local+center*w,-position.z/5000.0,w);
        texcoord=uv;lighting=shade;
      }`));
    gl.attachShader(program,shader(gl.FRAGMENT_SHADER,`
      precision mediump float;uniform sampler2D front;uniform sampler2D back;uniform bool printedBack;uniform vec3 paperColor;
      varying vec2 texcoord;varying float lighting;
      void main(){
        vec4 paper=gl_FrontFacing?texture2D(front,texcoord):
          (printedBack?texture2D(back,vec2(1.0-texcoord.x,texcoord.y)):vec4(paperColor,1.0));
        gl_FragColor=vec4(paper.rgb*(1.0-lighting),paper.a);
      }`));
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error('Page surface shader could not link');
    gl.useProgram(program);gl.frontFace(gl.CW);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
    const frontSide=spread&&direction>0?'book-right':'book-left';
    let frontPrint=pagePrint(page,width,height,frontSide);
    let backPrint=spread&&backPage?pagePrint(backPage,width,height,direction>0?'book-left':'book-right'):frontPrint;
    function texture(canvas,unit,name){
      const result=gl.createTexture();resources.push(['Texture',result]);gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,result);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas);gl.uniform1i(gl.getUniformLocation(program,name),unit);
    }
    texture(frontPrint,0,'front');texture(backPrint,1,'back');gl.uniform1i(gl.getUniformLocation(program,'printedBack'),spread?1:0);
    const columns=spread?48:16,rows=spread?16:48;
    const data=new Float32Array((columns+1)*(rows+1)*6);
    function buffer(target,values,usage){const b=gl.createBuffer();resources.push(['Buffer',b]);gl.bindBuffer(target,b);gl.bufferData(target,values,usage);return b;}
    const vertices=buffer(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);
    for(const [name,size,offset] of [['position',3,0],['uv',2,12],['shade',1,20]]){
      const location=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(location);gl.vertexAttribPointer(location,size,gl.FLOAT,false,24,offset);
    }
    const topology=curlTopology(columns,rows);buffer(gl.ELEMENT_ARRAY_BUFFER,topology,gl.STATIC_DRAW);
    const padX=spread?width:width*.4,padY=spread?height*.5:height*1.35,vw=width+2*padX,vh=height+2*padY;
    const ratio=Math.min(window.devicePixelRatio||1,2);
    element.width=Math.ceil(vw*ratio);element.height=Math.ceil(vh*ratio);
    element.style.cssText=`left:${-padX}px;top:${-padY}px;width:${vw}px;height:${vh}px;`;
    gl.viewport(0,0,element.width,element.height);
    const rail=page.closest('.scene-book'),railRect=rail.getBoundingClientRect();
    const pageLeft=spread?(direction>0?railRect.width/2:parseFloat(getComputedStyle(rail).paddingLeft)):parseFloat(getComputedStyle(rail).paddingLeft);
    const pageTop=parseFloat(getComputedStyle(rail).paddingTop);
    const gutterWidth=parseFloat(getComputedStyle(rail).getPropertyValue('--book-gutter-width'))||0;
    gl.uniform2f(gl.getUniformLocation(program,'viewport'),vw,vh);
    gl.uniform2f(gl.getUniformLocation(program,'padding'),padX,padY);
    gl.uniform2f(gl.getUniformLocation(program,'origin'),railRect.width/2-pageLeft,railRect.height/2-pageTop);
    gl.uniform1f(gl.getUniformLocation(program,'perspective'),parseFloat(getComputedStyle(rail).perspective)||1500);
    const frozen=new Map();let lastProgress=0;
    function updatePaperColor(){
      const rgb=getComputedStyle(rail).getPropertyValue('--book-paper-rgb').trim().split(',').map(v=>Number(v)/255);
      gl.uniform3f(gl.getUniformLocation(program,'paperColor'),...rgb);
    }
    updatePaperColor();
    function render(progress){
      lastProgress=progress;
      const points=spread?spreadCurlPoints(width,height,progress,direction,columns,rows,corner):spiralCurlPoints(width,height,progress,direction,columns,rows);
      for(let row=0;row<=rows;row++)for(let col=0;col<=columns;col++){
        const i=row*(columns+1)+col,p=points[i];
        const l=points[row*(columns+1)+Math.max(0,col-1)],r=points[row*(columns+1)+Math.min(columns,col+1)];
        const u=points[Math.max(0,row-1)*(columns+1)+col],d=points[Math.min(rows,row+1)*(columns+1)+col];
        const x=r.map((v,k)=>v-l[k]),y=d.map((v,k)=>v-u[k]);
        const n=[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]];
        // The binding's baked shadow stays constant; moving fold lighting
        // starts outside it, avoiding a pulse as the normal crosses the spine.
        const distance=(direction>0?col/columns:1-col/columns)*width;
        const ramp=spread&&gutterWidth>0?Math.min(1,distance/gutterWidth):1;
        const foldLight=(1-Math.abs(n[2])/Math.hypot(...n))*.17*ramp*ramp*(3-2*ramp);
        data.set([...p,col/columns,row/rows,foldLight],i*6);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER,vertices);gl.bufferSubData(gl.ARRAY_BUFFER,0,data);
      gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.drawElements(gl.TRIANGLES,topology.length,gl.UNSIGNED_SHORT,0);
    }
    function freeze(source,side){
      side=side||(source.classList.contains('book-right')?'book-right':'book-left');
      frozen.set(source,side);
      const print=pagePrint(source,width,height,side|| (source.classList.contains('book-right')?'book-right':'book-left'));
      source.querySelector('.book-page-raster')?.remove();
      const flat=document.createElement('canvas');flat.className='book-page-raster';flat.setAttribute('aria-hidden','true');
      flat.width=print.width;flat.height=print.height;flat.style.width=`${width}px`;flat.style.height=`${height}px`;flat.getContext('2d').drawImage(print,0,0);source.append(flat);
    }
    function dispose(){for(const [kind,value] of resources)gl[`delete${kind}`](value);gl.getExtension('WEBGL_lose_context')?.loseContext();}
    function refreshTheme(){
      frontPrint=pagePrint(page,width,height,frontSide);
      backPrint=spread&&backPage?pagePrint(backPage,width,height,direction>0?'book-left':'book-right'):frontPrint;
      texture(frontPrint,0,'front');texture(backPrint,1,'back');updatePaperColor();
      for(const [source,side] of frozen)freeze(source,side);
      render(lastProgress);
    }
    render(0);return {element,render,freeze,dispose,refreshTheme};
  }catch{
    for(const [kind,value] of resources)gl[`delete${kind}`](value);
    return null;
  }
}
