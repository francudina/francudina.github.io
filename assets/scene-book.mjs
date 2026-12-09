export function bookPair(index,count,spread){return [index,...(spread?[(index+1)%count]:[])];}
export function mountSceneBook(rail) {
  const pages=[...rail.children], media=matchMedia('(min-width:761px)'), reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let index=0,busy=false,gesture,suppressUntil=0,wheelUntil=0;
  let held=false,touchCount=0,nextTurnAt=performance.now()+1000,visible=false;
  const postpone=()=>{nextTurnAt=performance.now()+1000;};
  new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting);postpone();},{threshold:.2}).observe(rail);
  const stage=document.createElement('div');stage.className='scene-book-stage';
  rail.before(stage);stage.append(rail);
  const spine=document.createElement('div');spine.className='scene-book-spine';spine.setAttribute('aria-hidden','true');stage.append(spine);
  rail.classList.add('scene-book');
  const ribbon=document.createElement('span');ribbon.className='scene-book-ribbon';ribbon.setAttribute('aria-hidden','true');rail.append(ribbon);
  rail.setAttribute('aria-label','Lamp 01 photo book. Drag or swipe to turn pages.');
  const status=document.createElement('p');status.className='scene-book-status';status.setAttribute('aria-live','polite');stage.after(status);
  function hydrate(page){
    page.querySelectorAll('[data-srcset]').forEach(n=>{n.srcset=n.dataset.srcset;n.removeAttribute('data-srcset');});
    page.querySelectorAll('[data-src]').forEach(n=>{n.src=n.dataset.src;n.removeAttribute('data-src');});
  }
  function paint(){
    const pair=bookPair(index,pages.length,media.matches);
    pages.forEach((p,i)=>{p.hidden=!pair.includes(i);p.inert=p.hidden;p.classList.toggle('book-left',i===pair[0]);p.classList.toggle('book-right',i===pair[1]);});
    pair.forEach(i=>hydrate(pages[i]));
    status.textContent=`Drag or swipe to turn · ${pair.map(i=>i+1).join(' – ')} / ${pages.length}`;
  }
  paint();media.addEventListener('change',()=>{if(!busy)paint();});
  async function turn(direction){
    if(busy)return;busy=true;
    const spread=media.matches,step=spread?2:1,next=(index+direction*step+pages.length)%pages.length;
    const oldPair=bookPair(index,pages.length,spread),newPair=bookPair(next,pages.length,spread);
    for(const i of newPair){hydrate(pages[i]);pages[i].querySelector('img').loading='eager';}
    await Promise.all(newPair.map(i=>pages[i].querySelector('img').decode().catch(()=>{})));
    const frontPage=pages[direction>0&&spread?oldPair[1]:oldPair[0]];
    const backPage=pages[spread?(direction>0?newPair[0]:newPair[1]):next];
    const rect=frontPage.getBoundingClientRect(),width=rect.width,height=rect.height;
    const bookRect=rail.getBoundingClientRect();
    const leaf=document.createElement('div');leaf.className='book-whole-leaf';leaf.setAttribute('aria-hidden','true');leaf.inert=true;
    leaf.style.cssText=`width:${width}px;height:${height}px;left:${rect.left-bookRect.left}px;top:${rect.top-bookRect.top}px;transform-origin:${direction>0?'left':'right'} center;`;
    const front=document.createElement('div');front.className='book-whole-front';
    const back=document.createElement('div');back.className='book-whole-back';
    for(const [surface,page] of [[front,frontPage],[back,backPage]]){
      const content=page.cloneNode(true);
      content.hidden=false;content.inert=true;
      content.className='book-paper '+(surface===front?(direction>0?'book-right':'book-left'):(direction>0?'book-left':'book-right'));
      content.style.cssText=`width:${width}px;height:${height}px;margin:0;`;
      content.querySelectorAll('a').forEach(n=>n.tabIndex=-1);
      surface.append(content);
    }
    leaf.append(front,back);rail.append(leaf);
    // Underneath the turning sheet, keep the old stationary side until the
    // printed reverse lands. No content replacement on the turning sheet.
    const stationary=spread?pages[direction>0?oldPair[0]:oldPair[1]]:null;
    index=next;paint();
    if(stationary && !newPair.includes(pages.indexOf(stationary))){stationary.hidden=false;stationary.classList.add('book-stationary',direction>0?'book-left':'book-right');}
    const duration=reduced.matches?0:1150;
    await new Promise(resolve=>{
      let start;
      function frame(now){
        start??=now;
        const t=duration?Math.min(1,(now-start)/duration):1;
        const eased=t*t*(3-2*t),angle=eased*180,fold=Math.sin(eased*Math.PI);
        leaf.style.transform=`rotateY(${direction>0?-angle:angle}deg)`;
        // Shading belongs to each paper face, including the newly revealed page.
        front.style.setProperty('--fold-shade',String(fold*.12));
        back.style.setProperty('--fold-shade',String(fold*.12));
        leaf.style.boxShadow=`${(direction>0?-1:1)*fold*14}px ${fold*8}px ${fold*22}px rgba(40,30,15,${fold*.23})`;
        // The stationary page stays underneath until the turning sheet lands.
        if(t<1)requestAnimationFrame(frame);else resolve();
      }
      requestAnimationFrame(frame);
    });
    leaf.remove();if(stationary)stationary.classList.remove('book-stationary');busy=false;paint();postpone();
  }
  rail.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button!==0)return;held=true;postpone();gesture={id:e.pointerId,x:e.clientX,y:e.clientY,horizontal:false};},{passive:true});
  rail.addEventListener('pointermove',e=>{
    if(!gesture||gesture.id!==e.pointerId)return;
    postpone();
    const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
    if(!gesture.horizontal&&Math.abs(dy)>12&&Math.abs(dy)>Math.abs(dx)){gesture=undefined;return;}
    if(Math.abs(dx)>12&&Math.abs(dx)>Math.abs(dy)){gesture.horizontal=true;rail.setPointerCapture(e.pointerId);}
  },{passive:true});
  rail.addEventListener('pointerup',e=>{held=touchCount>0;postpone();if(!gesture||gesture.id!==e.pointerId)return;const dx=e.clientX-gesture.x;if(gesture.horizontal){suppressUntil=performance.now()+500;if(Math.abs(dx)>35)turn(dx<0?1:-1);}gesture=undefined;});
  rail.addEventListener('pointercancel',()=>{gesture=undefined;held=touchCount>0;postpone();});
  window.addEventListener('pointerup',()=>{held=touchCount>0;postpone();},{passive:true});
  rail.addEventListener('touchstart',e=>{touchCount=e.touches.length;held=true;postpone();},{passive:true});
  function touchRelease(e){if(!touchCount)return;touchCount=e.touches.length;held=touchCount>0;postpone();}
  window.addEventListener('touchend',touchRelease,{passive:true});
  window.addEventListener('touchcancel',touchRelease,{passive:true});
  rail.addEventListener('click',e=>{if(performance.now()<suppressUntil){e.preventDefault();e.stopImmediatePropagation();}},true);
  rail.addEventListener('dragstart',e=>e.preventDefault());
  setInterval(()=>{
    if(busy||held||!visible||document.hidden||reduced.matches||document.querySelector('dialog[open]')){postpone();return;}
    if(performance.now()>=nextTurnAt){postpone();turn(1);}
  },100);
  rail.addEventListener('wheel',e=>{postpone();if(e.ctrlKey||Math.abs(e.deltaX)<=Math.abs(e.deltaY))return;e.preventDefault();if(performance.now()>wheelUntil&&Math.abs(e.deltaX)>8){wheelUntil=performance.now()+1400;turn(e.deltaX>0?1:-1);}},{passive:false});
  rail.addEventListener('keydown',e=>{postpone();if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();turn(e.key==='ArrowRight'?1:-1);}});
}
