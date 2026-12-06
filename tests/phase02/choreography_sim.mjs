import { createChoreographer } from '../../js/three/choreography.js';
const listeners = new Map();
globalThis.window = {
  addEventListener(type, fn) { const a=listeners.get(type)||[]; a.push(fn); listeners.set(type,a); },
  removeEventListener(type, fn) { listeners.set(type,(listeners.get(type)||[]).filter(x=>x!==fn)); },
  dispatch(type, detail={}) { for (const fn of [...(listeners.get(type)||[])]) fn({detail}); }
};
const calls=[];
const d={
  play:(name,opts={})=>{calls.push([name,opts]);return true;},
  setScrollSource:()=>{}, markScrollDirty:()=>{}, getPreset:()=>calls.at(-1)?.[0]||null
};
const c=createChoreographer();
window.dispatch('ugh:scene-change',{scene:'evidence'});
c.attach(d);
if (calls[0]?.[0]!=='evidence' || !calls[0]?.[1]?.instant) throw Error('pre-ready scene intent lost');
window.dispatch('ugh:forgiven');
window.dispatch('ugh:instagram-reveal');
window.dispatch('ugh:scene-change',{scene:'instagram'});
window.dispatch('ugh:rejection-step',{step:1});
window.dispatch('ugh:reset');
const names=calls.map(x=>x[0]);
if (names.join(',')!=='evidence,success,instagram,instagram,intro') throw Error('unexpected event mapping: '+names.join(','));
c.destroy();
const n=calls.length;
window.dispatch('ugh:scene-change',{scene:'forgiveness'});
if(calls.length!==n) throw Error('destroy did not detach listeners');
console.log('PASS choreographer pre-ready intent, event mapping, rejection ignored, reset, destroy');
