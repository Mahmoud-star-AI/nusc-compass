const $=id=>document.getElementById(id);
const LIMIT_S=10;
/* only Computers & AI students */
(function(){let s=null;try{s=JSON.parse(sessionStorage.getItem('nusc-session')||'null');}catch(e){}
  if(!s||!/comput/i.test(s.faculty||'')){location.replace('../dashboard.html');}})();
const SAMPLE=`#include <iostream>
using namespace std;

int main() {
    int x, y;
    cout << "Enter x: ";
    cin >> x;
    cout << "Enter y: ";
    cin >> y;
    cout << "The sum is " << x + y << endl;
    return 0;
}
`;
const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function hl(t){
  return esc(t).replace(/(\/\/[^\n]*)|(&quot;|"[^"\n]*")|(#include)|(&lt;[a-z_+.\/]+&gt;)|\b(using|namespace|int|long|short|char|bool|double|float|auto|for|while|if|else|return|void|const|struct|class|template|typename|public|private|break|continue|true|false|unsigned|static|new|delete|nullptr|switch|case|do|constexpr)\b|\b(vector|string|map|set|sort|cin|cout|cerr|endl|begin|end|pair|queue|stack|min|max|size|push_back|printf|scanf)\b|\b(\d+)\b/g,
   (m,c,s,inc,h,k,f,n)=>c?'<span class=c>'+m+'</span>':s?'<span class=s>'+m+'</span>':inc?'<span class=k>'+m+'</span>':h?'<span class=s>'+m+'</span>':k?'<span class=k>'+m+'</span>':f?'<span class=f>'+m+'</span>':'<span class=n>'+m+'</span>')+'\n';
}
const src=$('src'); src.value=localStorage.getItem('nusc-cpp-src2')||SAMPLE;
let badLine=0;
function paint(){
  $('hl').innerHTML=hl(src.value);
  const n=src.value.split('\n').length; let g='';
  for(let i=1;i<=n;i++)g+='<div'+(i===badLine?' class=bad':'')+'>'+i+'</div>'; $('gut').innerHTML=g;
  sync();
}
function sync(){$('hl').scrollTop=src.scrollTop;$('hl').scrollLeft=src.scrollLeft;$('gut').scrollTop=src.scrollTop;}
src.addEventListener('input',()=>{badLine=0;localStorage.setItem('nusc-cpp-src2',src.value);paint();});
src.addEventListener('scroll',sync);
src.addEventListener('keydown',e=>{if(e.key==='Tab'){e.preventDefault();const a=src.selectionStart;src.setRangeText('    ',a,src.selectionEnd,'end');src.dispatchEvent(new Event('input'));}});
paint();

/* laptop-first warning */
const small=innerWidth<900||(navigator.deviceMemory&&navigator.deviceMemory<=4)||/Mobi|Android|iPhone|iPad/.test(navigator.userAgent);
if(small||/[?&]warn=1/.test(location.search))$('warn').hidden=false;
$('warn-x').onclick=()=>$('warn').hidden=true;

/* isolation: needed for live typing while the program runs */
if(!self.crossOriginIsolated){
  if(!('serviceWorker' in navigator)){$('loadtxt').textContent='This browser is not supported. Use a recent Chrome, Edge or Firefox on a laptop.';throw 0;}
  await navigator.serviceWorker.register('sw.js',{scope:'./'});await navigator.serviceWorker.ready;
  if(!sessionStorage.getItem('labs-reload')){sessionStorage.setItem('labs-reload','1');location.reload();await new Promise(()=>{});}
}
sessionStorage.removeItem('labs-reload');

const st=(t,e)=>{$('st').textContent=t;$('st').className='st'+(e?' e':'');};
const out=$('out');
let tin=null;
const add=(s,cls)=>{if(cls){const sp=document.createElement('span');sp.className=cls;sp.textContent=s;out.insertBefore(sp,tin);}else out.insertBefore(document.createTextNode(s),tin);out.scrollTop=out.scrollHeight;};
const cw=new Worker('compile-worker.js',{type:'module'});
let ready=false,compiling=false;
cw.onmessage=e=>{const m=e.data;
  if(m.t==='progress'){const p=m.total?m.done/m.total:0;$('barfill').style.width=(p*100).toFixed(1)+'%';$('loadtxt').textContent='Preparing the compiler... '+Math.round(p*100)+'% (first visit only, then it is saved)';}
  if(m.t==='warm'){ready=m.ok;if(m.ok){$('load').hidden=true;$('run').disabled=false;}else{$('loadtxt').textContent='The compiler could not start: '+m.log.slice(0,120);}}
  if(m.t==='compiled'){compiling=false;$('run').disabled=false;
    if(!m.ok){const t=m.log;const mm=t.match(/main\.cpp:(\d+):\d+: error/);badLine=mm?+mm[1]:0;paint();hideTin();out.textContent='';add(t.replace(/\n{3,}/g,'\n\n'),'er');const n=(t.match(/error:/g)||[]).length;st(n+(n===1?' error':' errors'),true);return;}
    startRun(m.wasm);}
};
cw.postMessage({t:'warm'});

let rw=null,sab,ctrl,data,queue='',waiting=false,eof=false,busy=0,lastT=0,timer=null,runStart=0;
function hideTin(){if(tin){tin.remove();tin=null;}}
function showTin(){if(tin)return;tin=document.createElement('input');tin.className='tin';tin.autocomplete='off';tin.spellcheck=false;tin.setAttribute('aria-label','Program input');
  const fit=()=>{tin.style.width=Math.max(2,tin.value.length+1)+'ch';};fit();tin.oninput=fit;
  tin.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();const s=tin.value;hideTin();add(s+'\n','typed');if(waiting)supply(s+'\n');else queue+=s+'\n';}
    else if(e.key==='d'&&e.ctrlKey){e.preventDefault();hideTin();eof=true;if(waiting)supply('',true);}};
  out.appendChild(tin);tin.focus();out.scrollTop=out.scrollHeight;}
function supply(str,end){const b=new TextEncoder().encode(str);data.set(b);Atomics.store(ctrl,1,end?0:b.length);Atomics.store(ctrl,0,1);Atomics.notify(ctrl,0);waiting=false;hideTin();lastT=performance.now();}
function startRun(wasm){
  hideTin();out.textContent='';st('Running...');$('stop').hidden=false;$('run').hidden=true;
  sab=new SharedArrayBuffer(16+65536);ctrl=new Int32Array(sab,0,4);data=new Uint8Array(sab,16);
  queue='';waiting=false;eof=false;busy=0;lastT=performance.now();runStart=performance.now();
  rw=new Worker('run-worker.js');
  rw.onmessage=e=>{const m=e.data;
    if(m.t==='out')add(m.s);
    if(m.t==='need'){busy+=performance.now()-lastT;waiting=true;
      if(queue.length){const c=queue.slice(0,60000);queue=queue.slice(c.length);supply(c);}
      else if(eof)supply('',true);
      else showTin();}
    if(m.t==='exit'){finish(m.code===0?'Finished in '+((performance.now()-runStart)/1000).toFixed(1)+' s':m.code==='limit'?'Output limit':m.code==='trap'?'Crashed':'Exit code '+m.code,m.code!==0);if(m.code==='trap')add('\n'+(m.msg||'Program crashed (for example a bad memory access).'),'er');}
  };
  rw.postMessage({wasm,sab},[wasm.buffer]);
  clearInterval(timer);timer=setInterval(()=>{const b=busy+(waiting?0:performance.now()-lastT);
    if(b>LIMIT_S*1000){add('\n[Time limit reached, program stopped]','er');finish('Time limit ('+LIMIT_S+' s)',true);}},100);
}
function finish(msg,bad){clearInterval(timer);if(rw){rw.terminate();rw=null;}$('stop').hidden=true;$('run').hidden=false;$('run').disabled=false;hideTin();st(msg,bad);}
$('run').onclick=()=>{if(!ready||compiling)return;compiling=true;$('run').disabled=true;badLine=0;paint();out.textContent='';st('Compiling...');cw.postMessage({t:'compile',src:src.value,std:$('std').value});};
$('stop').onclick=()=>{add('\n[Stopped]','nt');finish('Stopped',true);};
out.addEventListener('click',()=>{if(tin)tin.focus();});
window.__lab={get ready(){return ready;}};

$('clear').onclick=()=>{const keep=tin;out.textContent='';if(keep)out.appendChild(keep);if(keep)keep.focus();st('');};

document.body.classList.add('cppb');
const term=$('term');
const openTerm=()=>{term.hidden=false;};
$('tclose').onclick=()=>{term.hidden=true;};
$('ttog').onclick=()=>{term.hidden=!term.hidden;};
const _run=$('run').onclick;
$('run').onclick=()=>{if(!ready)return;openTerm();_run();};
$('grip').addEventListener('pointerdown',e=>{
  e.preventDefault();const ws=$('ws').getBoundingClientRect();$('grip').setPointerCapture(e.pointerId);
  const mv=ev=>{const h=Math.max(90,Math.min(ws.height*0.8,ws.bottom-ev.clientY));term.style.setProperty('--th',h+'px');};
  const up=()=>{$('grip').removeEventListener('pointermove',mv);$('grip').removeEventListener('pointerup',up);};
  $('grip').addEventListener('pointermove',mv);$('grip').addEventListener('pointerup',up);});
