export function resumeSpeed(current, target, elapsed) {
  return current + (target-current) * (1-Math.exp(-elapsed/650));
}
const rail = typeof document !== 'undefined' && document.querySelector('#sceneRail');
if (rail) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const originals = [...rail.children];
  let paused = reduced.matches, touching = false, visible = false;
  let resumeAt = 0, speed = 0, last = 0, expected = 0, position = 0, cycle = 0;
  let readinessAt = 0, ready = false;
  let userScrollUntil = 0;
  const delay = () => { resumeAt = performance.now()+350; speed = 0; };
  const hydrate = figure => {
    figure.querySelectorAll('[data-srcset]').forEach(node => { node.srcset=node.dataset.srcset; node.removeAttribute('data-srcset'); });
    figure.querySelectorAll('[data-src]').forEach(node => { node.src=node.dataset.src; node.removeAttribute('data-src'); });
  };
  // Clones are visual loop buffers; keyboard and screen readers use originals.
  const clone = figure => {
    const copy=figure.cloneNode(true);
    copy.setAttribute('aria-hidden','true');
    copy.querySelectorAll('a').forEach(node=>node.tabIndex=-1);
    copy.querySelectorAll('[src],[srcset]').forEach(node=>{
      for(const attr of ['src','srcset']) if(node.hasAttribute(attr)){node.setAttribute('data-'+attr,node.getAttribute(attr));node.removeAttribute(attr);}
    });
    return copy;
  };
  const before=originals.map(clone), after=originals.map(clone);
  rail.prepend(...before);rail.append(...after);
  function measure() {
    const offset=originals[0].offsetLeft-before[0].offsetLeft;
    if (!cycle) position=offset;
    else position=offset+(rail.scrollLeft%cycle)/cycle*offset;
    cycle=offset;expected=position;rail.scrollLeft=position;
  }
  measure();
  new ResizeObserver(measure).observe(rail);
  const loading = new IntersectionObserver(entries=>{
    entries.forEach(entry=>{if(entry.isIntersecting){hydrate(entry.target);loading.unobserve(entry.target);}});
  },{root:rail,rootMargin:'0px 450px',threshold:0});
  [...rail.children].forEach(figure=>loading.observe(figure));
  const viewport=new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting);last=0;},{rootMargin:'100px'});
  viewport.observe(rail);
  function normalize() {
    if (!cycle || touching) return;
    if (rail.scrollLeft<cycle*.5) rail.scrollLeft+=cycle;
    else if(rail.scrollLeft>cycle*2.5) rail.scrollLeft-=cycle;
    position=rail.scrollLeft;expected=position;
  }
  // Native touch scrolling emits pointercancel before the finger is released.
  // Track physical touches independently so autoplay stays stopped during a hold.
  let touchCount = 0;
  rail.addEventListener('touchstart',event=>{
    touchCount=event.touches.length;touching=true;delay();
  },{passive:true});
  function releaseTouch(event){
    if(!touchCount)return;
    touchCount=event.touches.length;
    touching=touchCount>0;
    if(!touching){userScrollUntil=performance.now()+1500;delay();normalize();}
  }
  window.addEventListener('touchend',releaseTouch,{passive:true});
  window.addEventListener('touchcancel',releaseTouch,{passive:true});
  let drag;
  let suppressClickUntil = 0;
  rail.addEventListener('pointerdown',event=>{
    if(event.pointerType==='mouse' && event.button!==0)return;
    touching=true;userScrollUntil=performance.now()+1500;delay();
    if(event.pointerType==='mouse') drag={id:event.pointerId,x:event.clientX,left:rail.scrollLeft,moved:false};
  },{passive:true});
  window.addEventListener('pointermove',event=>{
    if(!drag || event.pointerId!==drag.id)return;
    const dx=event.clientX-drag.x;
    if(!drag.moved && Math.abs(dx)<6)return;
    if(!drag.moved){drag.moved=true;rail.classList.add('is-dragging');rail.setPointerCapture(event.pointerId);}
    event.preventDefault();
    expected=drag.left-dx;position=expected;rail.scrollLeft=expected;
  },{passive:false});
  function endDrag(event){
    if(!touching && !drag)return;
    if(drag && event.pointerId!==drag.id)return;
    if(drag?.moved){
      suppressClickUntil=performance.now()+500;
      if(rail.hasPointerCapture(drag.id))rail.releasePointerCapture(drag.id);
    }
    drag=undefined;touching=touchCount>0;userScrollUntil=performance.now()+1500;rail.classList.remove('is-dragging');delay();normalize();
  }
  window.addEventListener('pointerup',endDrag,{passive:true});
  window.addEventListener('pointercancel',endDrag,{passive:true});
  rail.addEventListener('dragstart',event=>event.preventDefault());
  rail.addEventListener('click',event=>{
    if(performance.now()<suppressClickUntil){event.preventDefault();event.stopImmediatePropagation();}
  },true);
  rail.addEventListener('wheel',event=>{
    // Horizontal two-finger gestures pan this rail; vertical gestures scroll the page.
    if(event.ctrlKey)return;
    const horizontal=Math.abs(event.deltaX)>Math.abs(event.deltaY);
    if(!horizontal && !event.shiftKey)return;
    event.preventDefault();userScrollUntil=performance.now()+1500;delay();normalize();
    const unit=event.deltaMode===1?16:event.deltaMode===2?rail.clientWidth:1;
    position=rail.scrollLeft+(horizontal?event.deltaX:event.deltaY)*unit;
    expected=position;rail.scrollLeft=position;normalize();
  },{passive:false});
  rail.addEventListener('scroll',()=>{
    if(Math.abs(rail.scrollLeft-expected)>2){
      position=rail.scrollLeft;expected=position;
      if(touching || performance.now()<userScrollUntil){
        userScrollUntil=performance.now()+300;
        delay();
      }
      normalize();
    }
  },{passive:true});
  

  rail.addEventListener('keydown',e=>{
    if(e.target!==rail || !['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();delay();rail.scrollBy({left:(e.key==='ArrowRight'?1:-1)*rail.clientWidth*.8,behavior:reduced.matches?'instant':'smooth'});
  });
  reduced.addEventListener('change',()=>{paused=reduced.matches;});
  function frame(now){
    const dt=last?Math.min(now-last,50):0;last=now;
    const blocked=paused||touching||!visible||document.hidden||document.querySelector('dialog[open]')||now<resumeAt;
    if(!blocked){
      // Do not advance into unloaded imagery: upcoming cards are observed in advance.
      if(now>=readinessAt){
        const bounds=rail.getBoundingClientRect();
        ready=[...rail.children].filter(card=>{const r=card.getBoundingClientRect();return r.right>bounds.left && r.left<bounds.right+60;}).every(card=>{const img=card.querySelector('img');return img.complete && img.naturalWidth;});
        readinessAt=now+150;
      }
      speed=resumeSpeed(speed,ready?121.68:0,dt);
      position+=speed*dt/1000;expected=position;rail.scrollLeft=position;
      if(position>=cycle*2){position-=cycle;expected=position;rail.scrollLeft=position;}
    }else speed=0;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
