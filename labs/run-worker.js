let ctrl,data;
onmessage=async e=>{
  const {wasm,sab}=e.data; ctrl=new Int32Array(sab,0,4); data=new Uint8Array(sab,16);
  let mem; const dec=new TextDecoder(); let buf=[],last=performance.now(),total=0;
  const flush=()=>{if(buf.length){postMessage({t:'out',s:buf.join('')});buf=[];}last=performance.now();};
  let pend=null,pendOff=0;
  const dv=()=>new DataView(mem.buffer);
  const E={ESUCCESS:0,EBADF:8,ENOSYS:52,ENOENT:44};
  function readIn(len){ // blocking
    if(!pend||pendOff>=pend.length){
      flush(); postMessage({t:'need'});
      Atomics.store(ctrl,0,0); Atomics.wait(ctrl,0,0);
      const n=Atomics.load(ctrl,1); pend=data.slice(0,n); pendOff=0;
      if(n===0){pend=null;return new Uint8Array(0);}
    }
    const n=Math.min(len,pend.length-pendOff); const r=pend.subarray(pendOff,pendOff+n); pendOff+=n; return r;
  }
  const wasi={
    fd_write(fd,iovs,n,nw){const d=dv();let w=0;for(let i=0;i<n;i++){const p=d.getUint32(iovs+i*8,true),l=d.getUint32(iovs+i*8+4,true);const b=new Uint8Array(mem.buffer,p,l);total+=l;if(total>2e6){flush();postMessage({t:'out',s:'\n[output limit reached]\n'});postMessage({t:'exit',code:'limit'});throw new Error('limit');}buf.push(dec.decode(b,{stream:true}));w+=l;}d.setUint32(nw,w,true);if(performance.now()-last>40)flush();return 0;},
    fd_read(fd,iovs,n,nr){if(fd!==0)return E.EBADF;const d=dv();let r=0;for(let i=0;i<n;i++){const p=d.getUint32(iovs+i*8,true),l=d.getUint32(iovs+i*8+4,true);const c=readIn(l);new Uint8Array(mem.buffer,p,c.length).set(c);r+=c.length;if(c.length<l)break;}d.setUint32(nr,r,true);return 0;},
    fd_close(){return 0;},fd_seek(){return 70;},fd_sync(){return 0;},
    fd_fdstat_get(fd,p){if(fd>2)return E.EBADF;const d=dv();d.setUint8(p,2);d.setUint16(p+2,0,true);d.setBigUint64(p+8,0x1fffffffn,true);d.setBigUint64(p+16,0n,true);return 0;},
    fd_fdstat_set_flags(){return 0;},fd_filestat_get(fd,p){return E.EBADF;},
    fd_prestat_get(){return E.EBADF;},fd_prestat_dir_name(){return E.EBADF;},
    environ_sizes_get(a,b){const d=dv();d.setUint32(a,0,true);d.setUint32(b,0,true);return 0;},environ_get(){return 0;},
    args_sizes_get(a,b){const d=dv();d.setUint32(a,0,true);d.setUint32(b,0,true);return 0;},args_get(){return 0;},
    clock_time_get(id,prec,p){dv().setBigUint64(p,BigInt(Math.round(performance.now()*1e6)+(id===0?Date.now()*1e6:0)),true);return 0;},
    clock_res_get(id,p){dv().setBigUint64(p,1000n,true);return 0;},
    proc_exit(c){flush();postMessage({t:'exit',code:c});throw new Error('exit');},
    random_get(p,l){crypto.getRandomValues(new Uint8Array(mem.buffer,p,l));return 0;},
    path_open(){return E.ENOENT;},path_filestat_get(){return E.ENOENT;},path_create_directory(){return E.ENOENT;},path_unlink_file(){return E.ENOENT;},path_remove_directory(){return E.ENOENT;},path_rename(){return E.ENOENT;},
    poll_oneoff(){return E.ENOSYS;},sched_yield(){return 0;},fd_readdir(){return E.EBADF;},fd_advise(){return 0;},fd_allocate(){return E.ENOSYS;},fd_datasync(){return 0;},fd_pread(){return E.EBADF;},fd_pwrite(){return E.EBADF;},fd_tell(){return 70;},fd_renumber(){return E.EBADF;},fd_filestat_set_size(){return E.ENOSYS;},fd_filestat_set_times(){return E.ENOSYS;},fd_fdstat_set_rights(){return E.ENOSYS;},path_filestat_set_times(){return E.ENOSYS;},path_link(){return E.ENOSYS;},path_readlink(){return E.ENOSYS;},path_symlink(){return E.ENOSYS;},proc_raise(){return E.ENOSYS;},sock_accept(){return E.ENOSYS;},sock_recv(){return E.ENOSYS;},sock_send(){return E.ENOSYS;},sock_shutdown(){return E.ENOSYS;},
  };
  try{
    const mod=await WebAssembly.compile(wasm);
    const inst=await WebAssembly.instantiate(mod,{wasi_snapshot_preview1:wasi});
    mem=inst.exports.memory;
    inst.exports._start();
    flush();postMessage({t:'exit',code:0});
  }catch(err){flush(); if(!/^(exit|limit)$/.test(err.message)) postMessage({t:'exit',code:'trap',msg:String(err)});}
};
