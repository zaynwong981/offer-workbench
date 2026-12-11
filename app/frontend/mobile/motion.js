/* Small, local motion controller. No framework, timers on the input path, or service calls. */
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.MobileMotion=api;})(typeof globalThis==='object'?globalThis:this,function(root){
  'use strict';
  const project=(v,d=.998)=>(v/1000)*d/(1-d);
  const rubberband=(x,size,c=.55)=>(x*size*c)/(size+c*Math.abs(x));
  function velocity(samples,now){const list=samples.filter(s=>now-s.t<=100).slice(-5);if(list.length<2||now-list.at(-1).t>70)return 0;const dt=list.at(-1).t-list[0].t;return dt>0?Math.max(-2200,Math.min(2200,(list.at(-1).x-list[0].x)/dt*1000)):0;}
  // Exact critically damped solution; position and velocity are continuous on retarget.
  function step(x,v,target,dt,response=.34){const w=2*Math.PI/response,y=x-target,b=v+w*y,e=Math.exp(-w*dt);return {x:target+(y+b*dt)*e,v:(v-w*b*dt)*e};}
  const springs=new Set(),animations=new Map();let manual=false;
  const hasDOM=!!root.document;
  const query=hasDOM?root.matchMedia('(prefers-reduced-motion: reduce)'):null;
  if(hasDOM){try{manual=localStorage.getItem('offer-demo-reduced-motion')==='true'}catch{}}
  const reduced=()=>manual||!!query?.matches;
  class Spring {
    constructor(update,x=0){this.x=x;this.v=0;this.target=x;this.update=update;this.raf=0;this.done=null;this.last=0;springs.add(this);}
    stop(){if(this.raf)root.cancelAnimationFrame(this.raf);this.raf=0;this.done=null;}
    set(x){this.stop();this.x=this.target=x;this.v=0;this.update(x);}
    to(target,{velocity:v,done}={}){this.stop();this.target=target;if(Number.isFinite(v))this.v=v;this.done=done;this.last=root.performance.now();if(reduced()){this.finish();return;}const tick=now=>{const dt=Math.min(.032,Math.max(0,(now-this.last)/1000));this.last=now;const next=step(this.x,this.v,this.target,dt);this.x=next.x;this.v=next.v;this.update(this.x);if(Math.abs(this.x-this.target)<.15&&Math.abs(this.v)<1){this.finish();return;}this.raf=root.requestAnimationFrame(tick);};this.raf=root.requestAnimationFrame(tick);}
    finish(){if(this.raf)root.cancelAnimationFrame(this.raf);this.raf=0;this.x=this.target;this.v=0;this.update(this.x);const done=this.done;this.done=null;done?.();}
    dispose(){this.stop();springs.delete(this);}
  }
  function fade(el,channel='page'){
    if(!hasDOM||!el)return;
    const previous=animations.get(channel),opacity=previous?(Number(root.getComputedStyle(previous.effect.target).opacity)||.86):.86;
    previous?.cancel();animations.delete(channel);
    if(reduced()){el.style.opacity='1';return;}
    const animation=el.animate([{opacity},{opacity:1}],{duration:140,easing:'ease-out'});
    animations.set(channel,animation);animation.onfinish=()=>{if(animations.get(channel)===animation)animations.delete(channel);};
  }
  let sheetSpring=null,sheetElement=null,sheetGesture=null,swipeSpring=null,swipeCleanup=()=>{},sheetCancel=()=>{};
  function sheetOpen(el){const fresh=!el.open;if(fresh)el.showModal();if(el!==sheetElement){sheetSpring?.dispose();sheetElement=el;sheetSpring=new Spring(x=>{el.style.transform=`translate3d(0,${x}px,0)`;el.dataset.motion=Math.abs(x)<.15?'settled':'moving';});}if(fresh)sheetSpring.set(reduced()?0:el.offsetHeight);sheetSpring.to(0);}
  function sheetClose(el,done){if(!el.open){done?.();return;}sheetSpring?.to(el.offsetHeight+20,{done:()=>{el.close();el.style.transform='';el.dataset.motion='settled';done?.();}});}
  function bindSheet(el,handle,onDismiss){let dragged=false,suppress=false;
    sheetCancel=()=>{const g=sheetGesture;sheetGesture=null;if(g&&handle.hasPointerCapture(g.id))handle.releasePointerCapture(g.id);suppress=false;};
    handle.addEventListener('pointerdown',e=>{suppress=false;if(e.button!==0||!el.open||root.document.querySelector('#confirm')?.open)return;sheetSpring?.stop();sheetGesture={id:e.pointerId,start:e.clientY,base:sheetSpring?.x||0,samples:[],moved:false};dragged=false;handle.setPointerCapture(e.pointerId);});
    handle.addEventListener('pointermove',e=>{const g=sheetGesture;if(!g||e.pointerId!==g.id)return;const dy=e.clientY-g.start;if(!g.moved&&Math.abs(dy)<8)return;g.moved=true;dragged=true;const raw=g.base+dy,height=el.offsetHeight;const y=raw<0?rubberband(raw,180):raw>height?height+rubberband(raw-height,180):raw;sheetSpring.x=y;sheetSpring.v=0;sheetSpring.update(y);g.samples.push({x:y,t:e.timeStamp});g.samples=g.samples.slice(-5);});
    const finish=(e,cancel)=>{const g=sheetGesture;if(!g||g.id!==e.pointerId)return;sheetGesture=null;if(handle.hasPointerCapture(e.pointerId))handle.releasePointerCapture(e.pointerId);if(cancel||!g.moved){sheetSpring.to(0);return;}suppress=dragged;const v=velocity(g.samples,e.timeStamp);if(sheetSpring.x+project(v)>el.offsetHeight*.3){sheetSpring.v=v;onDismiss();}else sheetSpring.to(0,{velocity:v});};
    handle.addEventListener('pointerup',e=>finish(e,false));handle.addEventListener('pointercancel',e=>finish(e,true));
    handle.addEventListener('click',e=>{if(suppress){suppress=false;e.preventDefault();e.stopImmediatePropagation();}},true);
  }
  function resetSwipe(){swipeCleanup();swipeCleanup=()=>{};swipeSpring?.dispose();swipeSpring=null;}
  function bindSwipe(screen,{current,content,commit}){
    resetSwipe();let g=null,neighbor=null,destination=null,suppress=false;
    const deck=screen.querySelector('.progress-deck'),page=deck?.firstElementChild;if(!deck||!page)return;
    const width=402;
    function ensureNeighbor(sign){const next=current()+sign;if(next<0||next>2){neighbor?.remove();neighbor=null;destination=null;return false;}if(destination!==next){neighbor?.remove();neighbor=document.createElement('div');neighbor.className='swipe-neighbor';neighbor.inert=true;neighbor.setAttribute('aria-hidden','true');neighbor.innerHTML=content(next);neighbor.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));deck.append(neighbor);destination=next;}return true;}
    function paint(x){if(Math.abs(x)<.01){page.style.transform='';neighbor?.remove();neighbor=null;destination=null;deck.dataset.motion='settled';return;}const sign=x<=0?1:-1;const valid=ensureNeighbor(sign);const display=valid?(Math.abs(x)>width?Math.sign(x)*(width+rubberband(Math.abs(x)-width,100)):x):rubberband(x,width);page.style.transform=`translate3d(${display}px,0,0)`;if(neighbor)neighbor.style.transform=`translate3d(${display+sign*width}px,0,0)`;deck.dataset.motion=Math.abs(x)<.15?'settled':'moving';}
    swipeSpring=new Spring(paint);const spring=swipeSpring;
    const down=e=>{suppress=false;if(e.button!==0||e.target.closest('input,textarea,select,a,.ui-select,.filter-strip,details,.progress-tabs')||e.target.closest('button:not(.job-card)'))return;spring.stop();g={id:e.pointerId,x:e.clientX,y:e.clientY,base:spring.x,scroll:screen.scrollTop,locked:false,samples:[]};};
    const move=e=>{if(!g||g.id!==e.pointerId)return;const dx=e.clientX-g.x,dy=e.clientY-g.y;if(!g.locked){if(Math.abs(dy)>10&&Math.abs(dy)>Math.abs(dx)){g=null;spring.to(0);return;}if(Math.abs(dx)<10||Math.abs(dx)<Math.abs(dy)*1.3)return;g.locked=true;screen.setPointerCapture(e.pointerId);screen.classList.add('dragging');}e.preventDefault();const x=g.base+dx;spring.x=x;spring.v=0;paint(x);g.samples.push({x,t:e.timeStamp});g.samples=g.samples.slice(-5);};
    const end=(e,cancel)=>{if(!g||g.id!==e.pointerId)return;const old=g;g=null;screen.classList.remove('dragging');if(screen.hasPointerCapture(e.pointerId))screen.releasePointerCapture(e.pointerId);if(cancel||!old.locked){spring.to(0);return;}suppress=true;const v=velocity(old.samples,e.timeStamp),end=spring.x+project(v),sign=end<=0?1:-1;const to=current()+sign;if(Math.abs(end)>width*.3&&to>=0&&to<=2){ensureNeighbor(sign);spring.to(-sign*width,{velocity:v,done:()=>commit(to)});}else spring.to(0,{velocity:v,done:()=>{neighbor?.remove();neighbor=null;destination=null;}});};
    const up=e=>end(e,false),cancel=e=>end(e,true),click=e=>{if(suppress){suppress=false;e.preventDefault();e.stopImmediatePropagation();}};
    screen.addEventListener('pointerdown',down);screen.addEventListener('pointermove',move,{passive:false});screen.addEventListener('pointerup',up);screen.addEventListener('pointercancel',cancel);screen.addEventListener('click',click,true);
    swipeCleanup=()=>{if(g&&screen.hasPointerCapture(g.id))screen.releasePointerCapture(g.id);g=null;screen.classList.remove('dragging');page.style.transform='';neighbor?.remove();screen.removeEventListener('pointerdown',down);screen.removeEventListener('pointermove',move);screen.removeEventListener('pointerup',up);screen.removeEventListener('pointercancel',cancel);screen.removeEventListener('click',click,true);};
  }
  function settle(event){sheetCancel();resetSwipe();for(const s of [...springs])s.finish();for(const a of animations.values())a.cancel();animations.clear();if(hasDOM&&event?.type!=='pagehide')root.dispatchEvent(new Event('mobile-motion-settled'));}
  function setReduced(value){manual=!!value;if(hasDOM){try{localStorage.setItem('offer-demo-reduced-motion',String(manual))}catch{}root.document.documentElement.classList.toggle('reduce-motion',reduced());}if(reduced())settle();}
  if(hasDOM){setReduced(manual);query.addEventListener('change',()=>setReduced(manual));root.addEventListener('pagehide',settle);root.document.addEventListener('visibilitychange',()=>{if(root.document.hidden)settle()});}
  return {project,rubberband,velocity,step,Spring,reduced,setReduced,fade,sheetOpen,sheetClose,bindSheet,bindSwipe,resetSwipe,settle,restoreSheet:()=>sheetSpring?.to(0),idle:()=>[...springs].every(s=>!s.raf)&&animations.size===0};
});
