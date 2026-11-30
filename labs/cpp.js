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
    if(!m.ok){const t=m.log;const mm=t.match(/main\.cpp:(\d+):\d+: error/);badLine=mm?+mm[1]:0;paint();hideTin();out.textContent='';errOut(t.replace(/\n{3,}/g,'\n\n'));const n=(t.match(/error:/g)||[]).length;st(n+(n===1?' error':' errors'),true);return;}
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

/* ---------- member autocomplete (prototype) ---------- */
const STD={
 string:['size()','length()','empty()','substr(pos, len)','find(str)','push_back(c)','pop_back()','append(str)','clear()','erase(pos, len)','insert(pos, str)','c_str()','front()','back()','at(i)','compare(str)','replace(pos, len, str)'],
 vector:['size()','empty()','push_back(x)','pop_back()','back()','front()','begin()','end()','clear()','insert(it, x)','erase(it)','resize(n)','at(i)','emplace_back(x)','capacity()','reserve(n)'],
 map:['size()','empty()','find(key)','count(key)','insert(pair)','erase(key)','clear()','begin()','end()','at(key)','lower_bound(key)','upper_bound(key)'],
 set:['size()','empty()','find(x)','count(x)','insert(x)','erase(x)','clear()','begin()','end()','lower_bound(x)','upper_bound(x)'],
 queue:['push(x)','pop()','front()','back()','size()','empty()'],
 stack:['push(x)','pop()','top()','size()','empty()'],
 pair:['first','second'],
};
STD.unordered_map=STD.map;STD.unordered_set=STD.set;STD.deque=STD.vector.concat(['push_front(x)','pop_front()']);STD.array=['size()','at(i)','front()','back()','begin()','end()','fill(x)'];
const strip=t=>t.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,m=>m.replace(/[^\n]/g,' '));
function parseClasses(text){
  const t=strip(text),cls={};const re=/\b(class|struct)\s+(\w+)[^{;]*\{/g;let m;
  while((m=re.exec(t))){
    const name=m[2];let i=re.lastIndex,d=1,start=i;
    while(i<t.length&&d>0){if(t[i]==='{')d++;else if(t[i]==='}')d--;i++;}
    const body=t.slice(start,i-1);let acc=m[1]==='struct'?'public':'private',depth=0,cur='',items=[];
    for(const ch of body){
      if(ch==='{'){depth++;if(depth===1){cur+=ch;}continue;}
      if(ch==='}'){depth--;if(depth===0){flush(true);}continue;}
      if(depth>0)continue;
      if(ch===';'){flush(false);continue;}
      cur+=ch;
    }
    function flush(fnBody){
      let s=cur.replace(/\{$/,'').trim();cur='';
      const lab=s.match(/^(public|private|protected)\s*:\s*/);if(lab){acc=lab[1];s=s.slice(lab[0].length).trim();}
      if(!s||acc!=='public')return;
      const f=s.match(/^(?:virtual\s+|static\s+|inline\s+|const\s+)*([\w:<>,\s\*&]+?)\s+[\*&]?(\w+)\s*\(([^)]*)\)/);
      if(f&&f[2]!==name&&!/^(if|for|while|switch|return)$/.test(f[2])){items.push({n:f[2],k:'f',sig:f[2]+'('+f[3].trim()+')',ret:f[1].trim()});return;}
      if(s.includes('('))return;
      const decl=s.replace(/=.*$/,'').split(',');
      const first=decl[0].trim().match(/^(?:static\s+|const\s+|mutable\s+)*([\w:<>\s\*&]+?)\s+[\*&]?(\w+)(\[[^\]]*\])?$/);
      if(first){items.push({n:first[2],k:'v',sig:first[2],ret:first[1].trim()});
        decl.slice(1).forEach(x=>{const w=x.trim().match(/(\w+)$/);if(w)items.push({n:w[1],k:'v',sig:w[1],ret:first[1].trim()});});}
    }
    cls[name]=items;
  }
  return cls;
}
function typeOf(text,ident,pos,cls){
  const t=strip(text.slice(0,pos));
  const names=Object.keys(cls).concat(Object.keys(STD));
  const re=new RegExp('\\b('+names.join('|')+')\\b\\s*(?:<[^;(){}]*?>)?\\s*[&*]?\\s*\\b'+ident+'\\b\\s*(?=[;=({,)\\[])','g');
  let m,last=null;while((m=re.exec(t)))last=m[1];return last;
}
const ac=document.createElement('div');ac.className='ac';ac.hidden=true;document.querySelector('.cw').appendChild(ac);
let acItems=[],acSel=0,acStart=0,acMode='member';
const cvs=document.createElement('canvas').getContext('2d');cvs.font='14px "DejaVu Sans Mono",Consolas,monospace';
function charW(){const s=getComputedStyle(src);cvs.font=s.fontSize+' '+s.fontFamily;return cvs.measureText('M').width;}
function acClose(){ac.hidden=true;acItems=[];}
function acUpdate(){
  const pos=src.selectionStart,txt=src.value,before=txt.slice(0,pos);
  const m=before.match(/(\b\w+)\s*(\.|->)(\w*)$/);
  if(!m){wordUpdate();return;}
  acMode='member';
  const cls=parseClasses(txt),ty=typeOf(txt,m[1],pos-m[0].length,cls);
  if(!ty){acClose();return;}
  let items=cls[ty]?cls[ty]:(STD[ty]||[]).map(s=>({n:s.replace(/\(.*$/,''),k:/\(/.test(s)?'f':'v',sig:s,ret:''}));
  const pre=m[3].toLowerCase();
  items=items.filter(i=>i.n.toLowerCase().startsWith(pre));
  if(!items.length){acClose();return;}
  acItems=items;acSel=0;acStart=pos-m[3].length;
  ac.innerHTML='<div class="ach">'+ty+'</div>'+items.map((i,x)=>'<div class="aci'+(x?'':' on')+'" data-i="'+x+'"><span class="ak '+i.k+'">'+(i.k==='f'?'f':i.k==='v'?'v':i.k==='s'?'s':'k')+'</span><span class="an">'+i.n+'</span><span class="as">'+(i.k==='f'?i.sig.slice(i.n.length):'')+'</span><span class="ar">'+(i.ret||'')+'</span></div>').join('');
  const lines=txt.slice(0,pos).split('\n'),ln=lines.length-1,col=lines[ln].length-m[3].length;
  const lh=parseFloat(getComputedStyle(src).lineHeight);
  ac.style.left=Math.max(4,12+col*charW()-src.scrollLeft)+'px';ac.style.top=(10+(ln+1)*lh-src.scrollTop+2)+'px';ac.hidden=false;
  const room=document.querySelector('.cw').clientHeight,h=ac.offsetHeight,top=parseFloat(ac.style.top);
  if(top+h>room-4){ac.style.top=Math.max(4,top-lh-h-4)+'px';}
}
function acPick(i){
  const it=acItems[i];if(!it)return;const pos=src.selectionStart;
  let ins=it.n,caret;
  if(it.ins!==undefined){const ls0=src.value.lastIndexOf('\n',acStart-1)+1,ind0=src.value.slice(ls0).match(/^[ \t]*/)[0],ii=it.ins.replace(/\n/g,'\n'+ind0),c=ii.indexOf('$0');const text=ii.replace('$0','');src.setRangeText(text,acStart,pos,'end');if(c>=0)src.selectionStart=src.selectionEnd=acStart+c;acClose();src.dispatchEvent(new Event('input'));return;}
  if(it.k==='f'){const args=it.sig.slice(it.n.length+1,-1).trim();ins=it.n+'()';caret=args?it.n.length+1:ins.length;}
  src.setRangeText(ins,acStart,pos,'end');if(caret!==undefined)src.selectionStart=src.selectionEnd=acStart+caret;
  acClose();src.dispatchEvent(new Event('input'));
}
src.addEventListener('input',acUpdate);
src.addEventListener('click',acClose);
src.addEventListener('blur',()=>setTimeout(acClose,120));
src.addEventListener('keydown',e=>{
  if(ac.hidden)return;
  if(e.key==='Enter'&&acMode==='word'){acClose();return;}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();acSel=(acSel+(e.key==='ArrowDown'?1:-1)+acItems.length)%acItems.length;[...ac.querySelectorAll('.aci')].forEach((el,x)=>el.classList.toggle('on',x===acSel));ac.querySelector('.aci.on').scrollIntoView({block:'nearest'});}
  else if(e.key==='Enter'||e.key==='Tab'){e.preventDefault();e.stopImmediatePropagation();acPick(acSel);}
  else if(e.key==='Escape'){acClose();}
},true);
ac.addEventListener('mousedown',e=>{const el=e.target.closest('.aci');if(el){e.preventDefault();acPick(+el.dataset.i);}});

/* ---------- word + snippet completion ---------- */
const KW='int long short double float char bool string vector map set unordered_map unordered_set queue stack deque pair auto const static for while do if else switch case default break continue return class struct public private protected void include using namespace std cout cin cerr endl sort reverse swap min max abs sqrt pow getline to_string push_back size begin end true false nullptr new delete template typename typedef sizeof'.split(' ');
const SNIP=[
 {n:'main',d:'main function',ins:'int main() {\n    $0\n    return 0;\n}'},
 {n:'for',d:'for loop',ins:'for (int i = 0; i < $0; i++) {\n    \n}'},
 {n:'while',d:'while loop',ins:'while ($0) {\n    \n}'},
 {n:'if',d:'if statement',ins:'if ($0) {\n    \n}'},
 {n:'ifelse',d:'if / else',ins:'if ($0) {\n    \n} else {\n    \n}'},
 {n:'class',d:'class with public part',ins:'class $0 {\npublic:\n    \n};'},
 {n:'struct',d:'struct',ins:'struct $0 {\n    \n};'},
 {n:'cout',d:'print a line',ins:'cout << $0 << endl;'},
 {n:'cin',d:'read a value',ins:'cin >> $0;'},
 {n:'func',d:'function',ins:'int $0() {\n    return 0;\n}'},
 {n:'inc',d:'#include <iostream>',ins:'#include <iostream>\nusing namespace std;\n\n$0'},
];
function wordUpdate(){
  const pos=src.selectionStart,before=src.value.slice(0,pos);
  const m=before.match(/(?:^|[^\w.>])([A-Za-z_]\w*)$/);
  if(!m||m[1].length<2){acClose();return;}
  const w=m[1],lw=w.toLowerCase();
  let items=SNIP.filter(s=>s.n.startsWith(lw)).map(s=>({n:s.n,k:'s',sig:'',ret:s.d,ins:s.ins}));
  items=items.concat(KW.filter(k=>k.startsWith(lw)&&k!==w).map(k=>({n:k,k:'k',sig:'',ret:'',ins:k})));
  if(!items.length||(items.length===1&&items[0].n===w&&items[0].k==='k')){acClose();return;}
  items=items.slice(0,8);acMode='word';acItems=items;acSel=0;acStart=pos-w.length;
  ac.innerHTML='<div class="ach">Tab to insert</div>'+items.map((i,x)=>'<div class="aci'+(x?'':' on')+'" data-i="'+x+'"><span class="ak '+i.k+'">'+(i.k==='s'?'s':'k')+'</span><span class="an">'+i.n+'</span><span class="ar">'+(i.ret||'')+'</span></div>').join('');
  const lines=src.value.slice(0,pos).split('\n'),ln=lines.length-1,col=lines[ln].length-w.length,lh=parseFloat(getComputedStyle(src).lineHeight);
  ac.style.left=Math.max(4,12+col*charW()-src.scrollLeft)+'px';ac.style.top=(10+(ln+1)*lh-src.scrollTop+2)+'px';ac.hidden=false;
  const room=document.querySelector('.cw').clientHeight,h=ac.offsetHeight,top=parseFloat(ac.style.top);if(top+h>room-4)ac.style.top=Math.max(4,top-lh-h-4)+'px';
}
/* ---------- auto-indent and auto-close ---------- */
const PAIRS={'(':')','[':']','{':'}','"':'"',"'":"'"};
function fire(){src.dispatchEvent(new Event('input'));}
src.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  const s=src.selectionStart,en=src.selectionEnd,v=src.value;
  if(e.key==='Tab'&&!e.shiftKey&&s===en){
    const wm=v.slice(0,s).match(/(?:^|[^\w])(\w+)$/);
    if(wm){const sn=SNIP.find(x=>x.n===wm[1]);
      if(sn){e.preventDefault();e.stopImmediatePropagation();
        const ls=v.lastIndexOf('\n',s-1)+1,ind=v.slice(ls).match(/^[ \t]*/)[0];
        const text=sn.ins.replace('$0','\u0000').replace(/\n/g,'\n'+ind);const c=text.indexOf('\u0000');
        src.setRangeText(text.replace('\u0000',''),s-wm[1].length,s,'end');src.selectionStart=src.selectionEnd=s-wm[1].length+c;fire();return;}}
    return;
  }
  if(e.key==='Enter'){
    e.preventDefault();
    const ls=v.lastIndexOf('\n',s-1)+1,ind=v.slice(ls,s).match(/^[ \t]*/)[0],prev=v[s-1],next=v[en];
    let ins;
    if(prev==='{'&&next==='}'){ins='\n'+ind+'    \n'+ind;src.setRangeText(ins,s,en,'end');src.selectionStart=src.selectionEnd=s+1+ind.length+4;}
    else{ins='\n'+ind+(prev==='{'?'    ':'');src.setRangeText(ins,s,en,'end');}
    fire();return;
  }
  if(e.key==='Backspace'&&s===en&&s>0&&PAIRS[v[s-1]]&&PAIRS[v[s-1]]===v[s]){e.preventDefault();src.setRangeText('',s-1,s+1,'end');fire();return;}
  if(PAIRS[e.key]){
    const close=PAIRS[e.key];
    if(s!==en){e.preventDefault();src.setRangeText(e.key+v.slice(s,en)+close,s,en,'end');src.selectionStart=s+1;src.selectionEnd=en+1;fire();return;}
    if((e.key==='"'||e.key==="'")){if(v[s]===e.key){e.preventDefault();src.selectionStart=src.selectionEnd=s+1;return;}if(/\w/.test(v[s-1]||''))return;}
    e.preventDefault();src.setRangeText(e.key+close,s,s,'end');src.selectionStart=src.selectionEnd=s+1;fire();return;
  }
  if((e.key===')'||e.key===']'||e.key==='}')&&s===en&&v[s]===e.key){e.preventDefault();src.selectionStart=src.selectionEnd=s+1;return;}
},true);
/* ---------- open / download ---------- */
const bar=document.querySelector('.top');
const mk=(id,t)=>{const b=document.createElement('button');b.className='tog';b.id=id;b.textContent=t;return b;};
const dl=mk('dl','Download .cpp'),op=mk('op','Open file');
bar.insertBefore(op,$('ttog'));bar.insertBefore(dl,$('ttog'));
const fi=document.createElement('input');fi.type='file';fi.accept='.cpp,.cc,.cxx,.h,.hpp,.txt';fi.hidden=true;document.body.appendChild(fi);
op.onclick=()=>fi.click();
fi.onchange=()=>{const f=fi.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{src.value=String(r.result);badLine=0;localStorage.setItem('nusc-cpp-src2',src.value);paint();fi.value='';};r.readAsText(f);};
dl.onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([src.value],{type:'text/plain'}));a.download='main.cpp';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);};
/* ---------- click an error line to jump ---------- */
function gotoLine(l,c){const lines=src.value.split('\n');let off=0;for(let i=0;i<l-1&&i<lines.length;i++)off+=lines[i].length+1;off+=Math.max(0,(c||1)-1);
  src.focus();src.setSelectionRange(off,off);const lh=parseFloat(getComputedStyle(src).lineHeight);src.scrollTop=Math.max(0,(l-4)*lh);sync();}
function errOut(t){const arr=t.split('\n');arr.forEach((ln,i)=>{const sp=document.createElement('span');sp.className='er';sp.textContent=ln+(i<arr.length-1?'\n':'');const m=ln.match(/main\.cpp:(\d+):(\d+)/);if(m){sp.classList.add('jump');sp.title='Go to line '+m[1];sp.onclick=()=>gotoLine(+m[1],+m[2]);}out.insertBefore(sp,tin);});out.scrollTop=0;}
