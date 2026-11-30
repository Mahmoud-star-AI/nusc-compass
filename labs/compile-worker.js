import {runClang} from './pkg/bundle.js';
const BITS=['algorithm','array','bitset','cassert','cctype','climits','cmath','cstdio','cstdlib','cstring','ctime','deque','functional','iomanip','iostream','iterator','limits','list','map','memory','numeric','queue','random','set','sstream','stack','string','tuple','unordered_map','unordered_set','utility','vector','chrono','complex','cstdint','fstream','optional','variant','string_view','span','ranges','numbers'].map(h=>'#include <'+h+'>').join('\n')+'\n';
let ready=false;
function prog(ev){postMessage({t:'progress',done:ev.doneLength,total:ev.totalLength});}
async function compile(src,std){
  const out=[]; const w=b=>{if(b)out.push(new TextDecoder().decode(b));};
  const t0=performance.now();
  try{
    const o=await runClang(['clang++','-std='+std,'-O1','-fno-exceptions','--target=wasm32-wasip1','-I/inc','main.cpp','-o','a.wasm'],{'main.cpp':src,inc:{bits:{'stdc++.h':BITS}}},{stdout:w,stderr:w,fetchProgress:prog});
    return {ok:true,wasm:o['a.wasm'],log:out.join(''),ms:performance.now()-t0};
  }catch(e){return {ok:false,log:out.join('')||String(e),ms:performance.now()-t0};}
}
onmessage=async e=>{
  const m=e.data;
  if(m.t==='warm'){try{await runClang(['clang++','--version'],{},{stdout:()=>{},stderr:()=>{},fetchProgress:prog});}catch(e){} const r=await compile('int main(){}','c++20');postMessage({t:'warm',ok:r.ok,ms:r.ms,log:r.log});}
  else if(m.t==='compile'){const r=await compile(m.src,m.std||'c++20');postMessage({t:'compiled',...r},r.wasm?[r.wasm.buffer]:[]);}
};
