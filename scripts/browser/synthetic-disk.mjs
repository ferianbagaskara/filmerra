/* global window, Blob */
// Test-only File System Access picker adapter backed by actual temporary JSON
// files. Independent browser contexts can observe the same file bytes without
// sharing IndexedDB, sessionStorage or localStorage. We do not simulate provider
// synchronization/locking guarantees: test sequentially materialized bytes only.
import { mkdtemp, readFile, writeFile, rename, rm } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

export async function syntheticDisk() {
  const root=await mkdtemp(join(tmpdir(),'filmerra-portable-'))
  const writes=new Map()
  const registered=new Set()
  function path(name){
    if(typeof name!=='string'||!/^[-a-z0-9]+\.json$/.test(name))throw new Error('Invalid synthetic filename')
    return join(root,name)
  }
  async function put(name,raw){
    registered.add(name)
    await writeFile(path(name),raw,'utf8')
  }
  const read=name=>readFile(path(name),'utf8')
  async function install(context,selected){
    if(!registered.has(selected))throw new Error('Select a registered synthetic file')
    await context.exposeBinding('__filmerraSyntheticDisk',async(_source,action,args)=>{
      const {name,raw}=args
      if(!registered.has(name))throw new Error('Unknown synthetic file')
      if(action==='read')return read(name)
      if(action==='write'){
        const temporary=join(root,randomUUID()+'.tmp')
        await writeFile(temporary,raw,'utf8');await rename(temporary,path(name))
        writes.set(name,(writes.get(name)??0)+1);return
      }
      throw new Error('Unknown synthetic disk action')
    })
    await context.addInitScript(name=>{
      const handle=()=>({name,queryPermission:async()=> 'granted',requestPermission:async()=> 'granted',
        getFile:async()=>new Blob([await window.__filmerraSyntheticDisk('read',{name})],{type:'application/json'}),
        createWritable:async()=>{
          let staged=''
          return {write:async raw=>{staged=raw},close:async()=>window.__filmerraSyntheticDisk('write',{name,raw:staged}),abort:async()=>{}}
        }})
      window.showOpenFilePicker=async()=>[handle()]
      window.showSaveFilePicker=async()=>handle()
    },selected)
  }
  return {put,read,install,writes:name=>writes.get(name)??0,dispose:()=>rm(root,{recursive:true,force:true})}
}
