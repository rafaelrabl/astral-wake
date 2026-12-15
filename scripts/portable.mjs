import { build } from 'vite'
import {gzipSync} from 'node:zlib'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { extname } from 'node:path'

const publicBuild=process.argv.includes('--public-offline')
const output=publicBuild?'docs/index.html':'Astral Wake.html'
const files={}
const types={'.mp3':'audio/mpeg','.svg':'image/svg+xml','.webp':'image/webp'}
async function encode(name) {
  const bytes=await readFile('public/'+name)
  files[name]='data:'+types[extname(name)]+';base64,'+bytes.toString('base64')
}
// The public build accepts artwork only, even when local sound samples exist.
const dirs=publicBuild?['art']:['art','audio']
for(const dir of dirs){
  const entries=await readdir('public/'+dir).catch(err=>{
    if(dir==='audio'&&err.code==='ENOENT')return []
    throw err
  })
  for(const name of entries){
    if(extname(name)===(dir==='art'?'.webp':'.mp3'))await encode(dir+'/'+name)
  }
}
await encode('star.svg')
// The portrait and favicon already go directly into the HTML. Keep them out of the
// texture/audio lookup so the portable file doesn't carry a second copy.
const runtimeFiles={...files}
delete runtimeFiles['art/riven.webp']
delete runtimeFiles['star.svg']
const bundle=await build({
  configFile:false,base:'./',logLevel:'error',
  define:{__GAME_FILES__:"globalThis.__GAME_FILES__",__HAS_SAMPLES__:JSON.stringify(!!files['audio/rain.mp3'])},
  build:{write:false,target:'esnext',assetsInlineLimit:100000,rollupOptions:{output:{inlineDynamicImports:true}}}
})
const data=bundle.output
// The standalone build needs a modern WebGL 2 browser. Keep the WOFF2
// version of each face and omit the duplicate legacy WOFF fallback.
const css=data.find(o=>o.fileName.endsWith('.css')).source.replace(/,url\(data:font\/woff;[^)]+\) format\("woff"\)/g,'')
const js=data.find(o=>o.type==='chunk').code
// Only compress code. Keep the already encoded artwork and optional local
// samples outside the module so the browser can access them directly.
if(publicBuild&&/audio\/mpeg|\.mp3|base64,SUQz/i.test(js))throw new Error('Public script contains sample references')
const moduleCode='document.querySelector("#initial").textContent='+JSON.stringify(css)+';\n'+js
const packed=gzipSync(moduleCode,{level:9}).toString('base64')
const bootstrap=`
globalThis.__GAME_FILES__=${JSON.stringify(runtimeFiles)};
try{
  const bytes=Uint8Array.from(atob("${packed}"),c=>c.charCodeAt(0));
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  const file=URL.createObjectURL(new Blob([await new Response(stream).arrayBuffer()],{type:"text/javascript"}));
  try{await import(file)}finally{URL.revokeObjectURL(file)}
}catch(error){
  document.querySelector("#load p").textContent="Open this file in a current browser with WebGL 2 enabled.";
  throw error
}`
let html=data.find(o=>o.fileName==='index.html').source
html=html.replace(/<link[^>]*rel="stylesheet"[^>]*>/,()=>'<style id="initial">body{margin:0;color:white;background:#070b14}body>:not(#load){display:none}#load{display:grid;place-items:center;height:90vh}</style>')
  .replace(/<script[^>]*type="module"[^>]*><\/script>/,()=>'<script type="module">'+bootstrap+'</script>')
  .replace('./art/riven.webp',files['art/riven.webp'])
  .replace('./star.svg',files['star.svg'])
if(/(?:href|src)="\.\//.test(html)) throw new Error('Unresolved resource in game')
const notices=await readFile('public/THIRD_PARTY_NOTICES.txt','utf8')
html=html.replace('</body>',()=>'<template id="third-party-notices"><pre>'+notices.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</pre></template></body>')
if(publicBuild){
  if(/audio\/mpeg|\.mp3|base64,SUQz/i.test(html))throw new Error('Public build contains sample references')
  if(Buffer.byteLength(html)>=2000000)console.warn('Public file has reached 2 MB')
  await mkdir('docs',{recursive:true})
}
await writeFile(output,html)
console.log('Created '+output+' ('+(Buffer.byteLength(html)/1048576).toFixed(2)+' MiB)')
