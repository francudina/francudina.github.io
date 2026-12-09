export function bookTurnMetrics({manual,method,spread,direction,from,to,index}) {
  if(!manual)return null;
  return {section_id:'atmosphere',link_location:'scene_book',method,
    book_layout:spread?'spread':'spiral',screen_size:spread?'large':'small',
    direction:direction>0?'next':'previous',axis:spread?'horizontal':'vertical',
    from_scenes:from.join(' '),to_scenes:to.join(' '),page_index:index+1};
}
function trackBookTurn(params){
  if(!params)return;
  try{
    if(window.nioquantAnalytics)window.nioquantAnalytics.track('lamp_book_turn',params);
    else {const queue=window.nioquantAnalyticsQueue||=[];if(queue.length<100)queue.push(['lamp_book_turn',params]);}
  }catch{/* Analytics never interrupts page turning. */}
}
export function bookPair(index,count,spread){return [index,...(spread?[(index+1)%count]:[])];}
export function mountSceneBook(rail) {
  const pages=[...rail.children], media=matchMedia('(min-width:761px)'), reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let index=0,busy=false,gesture,suppressUntil=0,wheelUntil=0;
  let finishRequested=false,queuedTurn=0;
  let held=false,touchCount=0,nextTurnAt=performance.now()+1350,visible=false;
  const postpone=()=>{nextTurnAt=performance.now()+1350;};
  new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting);if(visible)prefetch();postpone();},{threshold:.2}).observe(rail);
  const stage=document.createElement('div');stage.className='scene-book-stage';
  rail.before(stage);stage.append(rail);
  const spine=document.createElement('div');spine.className='scene-book-spine';spine.setAttribute('aria-hidden','true');stage.append(spine);
  const spiral=document.createElement('div');spiral.className='scene-book-spiral';spiral.setAttribute('aria-hidden','true');
  for(let i=0;i<10;i++){
    const ring=document.createElement('span');
    ring.innerHTML='<svg viewBox="0 0 22 34" fill="none" aria-hidden="true"><ellipse cx="11" cy="29" rx="6" ry="2.3" fill="#494a3b" opacity=".4"/><path d="M9 29C4 29 4 22 4 16C4 8 5 3 10 3C15 3 16 9 16 16C16 23 15 29 11 29" stroke="#41433c" stroke-width="3.4" stroke-linecap="round"/><path d="M12 29C8 28 8 22 8 16C8 9 8 4 12 4C17 4 18 10 18 16C18 23 17 28 14 29" stroke="#72756a" stroke-width="2.3" stroke-linecap="round"/><path d="M8 27C6 25 6 21 6 16C6 10 7 6 10 5" stroke="#dddcd0" stroke-width="1.25" stroke-linecap="round"/><path d="M13 5C16 6 16 11 16 16" stroke="#bfc0b2" stroke-width=".9" stroke-linecap="round"/></svg>';
    spiral.append(ring);
  }stage.append(spiral);
  rail.classList.add('scene-book');
  const ribbon=document.createElement('span');ribbon.className='scene-book-ribbon';ribbon.setAttribute('aria-hidden','true');rail.append(ribbon);
  rail.setAttribute('aria-label','Lamp 01 photo book. Drag or swipe to turn pages.');
  function hydrate(page){
    page.querySelectorAll('[data-srcset]').forEach(n=>{n.srcset=n.dataset.srcset;n.removeAttribute('data-srcset');});
    page.querySelectorAll('[data-src]').forEach(n=>{n.src=n.dataset.src;n.removeAttribute('data-src');});
  }
  const visiblePair=i=>media.matches?bookPair(i,pages.length,true):[i];
  function prefetch(){
    if(!visible)return;
    const step=media.matches?2:1;
    for(const direction of [-1,1]){
      const next=(index+direction*step+pages.length)%pages.length;
      for(const i of visiblePair(next)){
        hydrate(pages[i]);const img=pages[i].querySelector('img');
        img.loading='eager';img.decode().catch(()=>{});
      }
    }
  }
  function paint(){
    const pair=visiblePair(index);
    pages.forEach((p,i)=>{p.hidden=!pair.includes(i);p.inert=p.hidden;p.classList.toggle('book-left',i===pair[0]);p.classList.toggle('book-right',i===pair[1]);});
    pair.forEach(i=>hydrate(pages[i]));
    if(!busy)prefetch();
  }
  paint();media.addEventListener('change',()=>{if(!busy)paint();});
  async function turn(direction,manual=false,method='auto'){
    if(busy){if(manual){queuedTurn={direction,method};finishRequested=true;}return;}busy=true;finishRequested=false;
    const spread=media.matches,step=spread?2:1,next=(index+direction*step+pages.length)%pages.length;
    const oldPair=visiblePair(index),newPair=visiblePair(next);
    for(const i of newPair){hydrate(pages[i]);pages[i].querySelector('img').loading='eager';}
    await Promise.all(newPair.map(i=>pages[i].querySelector('img').decode().catch(()=>{})));
    const frontPage=pages[direction>0&&spread?oldPair[1]:oldPair[0]];
    const backPage=pages[spread?(direction>0?newPair[0]:newPair[1]):next];
    const rect=frontPage.getBoundingClientRect(),width=rect.width,height=rect.height;
    const bookRect=rail.getBoundingClientRect();
    const leaf=document.createElement('div');leaf.className='book-whole-leaf'+(spread?'':' book-spiral-leaf');leaf.setAttribute('aria-hidden','true');leaf.inert=true;
    leaf.style.cssText=`width:${width}px;height:${height}px;left:${rect.left-bookRect.left}px;top:${rect.top-bookRect.top}px;transform-origin:${spread?(direction>0?'left center':'right center'):'center top'};`;
    const front=document.createElement('div');front.className='book-whole-front';
    const back=document.createElement('div');back.className='book-whole-back';
    for(const [surface,page] of [[front,frontPage],[back,backPage]]){
      if(!spread && surface===back)continue;
      const content=page.cloneNode(true);
      content.hidden=false;content.inert=true;
      content.className='book-paper '+(surface===front?(direction>0?'book-right':'book-left'):(direction>0?'book-left':'book-right'));
      content.style.cssText=`width:${width}px;height:${height}px;margin:0;`;
      content.querySelectorAll('a').forEach(n=>n.tabIndex=-1);
      surface.append(content);
    }
    leaf.style.transform=spread?'rotateY(0deg)':'rotateX(0deg)';
    leaf.append(front,back);
    const previousMinHeight=rail.style.minHeight;
    rail.style.minHeight=`${rail.getBoundingClientRect().height}px`;
    rail.append(leaf);
    // Composite the outgoing sheet before changing the page beneath it.
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    // Underneath the turning sheet, keep the old stationary side until the
    // printed reverse lands. No content replacement on the turning sheet.
    const stationary=spread?pages[direction>0?oldPair[0]:oldPair[1]]:null;
    index=next;paint();
    if(stationary && !newPair.includes(pages.indexOf(stationary))){stationary.hidden=false;stationary.classList.add('book-stationary',direction>0?'book-left':'book-right');}
    const duration=reduced.matches?0:manual?(spread?650:900):(spread?1150:1650);
    await new Promise(resolve=>{
      let start;
      function frame(now){
        start??=now;
        const t=finishRequested?1:duration?Math.min(1,(now-start)/duration):1;
        const eased=t*t*(3-2*t),angle=eased*(spread?180:360),fold=Math.abs(Math.sin(eased*Math.PI*(spread?1:2)));
        leaf.style.transform=spread?`rotateY(${direction>0?-angle:angle}deg)`:`rotateX(${direction>0?angle:-angle}deg)`;
        // After crossing the binding, the sheet completes its turn behind the book.
        if(!spread)leaf.style.zIndex=angle>180?'0':'8';
        // Shading belongs to each paper face, including the newly revealed page.
        front.style.setProperty('--fold-shade',String(fold*.12));
        back.style.setProperty('--fold-shade',String(fold*.12));
        leaf.style.boxShadow=`${(direction>0?-1:1)*fold*14}px ${fold*8}px ${fold*22}px rgba(40,30,15,${fold*.23})`;
        // The stationary page stays underneath until the turning sheet lands.
        if(t<1)requestAnimationFrame(frame);else resolve();
      }
      requestAnimationFrame(frame);
    });
    leaf.remove();rail.style.minHeight=previousMinHeight;if(stationary)stationary.classList.remove('book-stationary');busy=false;paint();postpone();
    trackBookTurn(bookTurnMetrics({manual,method,spread,direction,from:oldPair.map(i=>pages[i].querySelector('[data-scene]').dataset.scene),to:newPair.map(i=>pages[i].querySelector('[data-scene]').dataset.scene),index:next}));
    if(queuedTurn){const pending=queuedTurn;queuedTurn=0;turn(pending.direction,true,pending.method);}
  }
  rail.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button!==0)return;held=true;postpone();gesture={pointerType:e.pointerType,id:e.pointerId,x:e.clientX,y:e.clientY,horizontal:false};},{passive:true});
  rail.addEventListener('pointermove',e=>{
    if(!gesture||gesture.id!==e.pointerId)return;
    postpone();
    const dx=media.matches?e.clientX-gesture.x:e.clientY-gesture.y,dy=media.matches?e.clientY-gesture.y:e.clientX-gesture.x;
    if(!gesture.horizontal&&Math.abs(dy)>8&&Math.abs(dy)>Math.abs(dx)){gesture=undefined;return;}
    if(Math.abs(dx)>8&&Math.abs(dx)>Math.abs(dy)){gesture.horizontal=true;rail.setPointerCapture(e.pointerId);}
  },{passive:true});
  rail.addEventListener('pointerup',e=>{held=touchCount>0;postpone();if(!gesture||gesture.id!==e.pointerId)return;const dx=media.matches?e.clientX-gesture.x:e.clientY-gesture.y;if(gesture.horizontal){suppressUntil=performance.now()+500;if(Math.abs(dx)>22)turn(dx<0?1:-1,true,gesture.pointerType==='mouse'?'mouse_drag':gesture.pointerType==='pen'?'pen_swipe':'touch_swipe');}gesture=undefined;});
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
  rail.addEventListener('wheel',e=>{postpone();if(e.ctrlKey||Math.abs(e.deltaX)<=Math.abs(e.deltaY))return;e.preventDefault();if(performance.now()>wheelUntil&&Math.abs(e.deltaX)>8){wheelUntil=performance.now()+1400;turn(e.deltaX>0?1:-1,true,'trackpad_scroll');}},{passive:false});
  rail.addEventListener('keydown',e=>{postpone();if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();turn(e.key==='ArrowRight'?1:-1,true,'keyboard');}});
}
