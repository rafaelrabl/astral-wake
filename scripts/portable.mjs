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
// Package the same release mixes on disk and online. Keep private recordings
// in public/audio out, and sort names for reproducible builds across hosts.
for(const [dir,ext] of [['art','.webp'],['mix','.mp3']]){
  for(const name of (await readdir('public/'+dir)).sort()){
    if(extname(name)===ext&&!name.startsWith('.'))await encode(dir+'/'+name)
  }
}
const audio=Object.keys(files).filter(name=>name.startsWith('mix/'))
if(!audio.some(name=>name.startsWith('mix/foley-'))||!audio.some(name=>!name.startsWith('mix/foley-')))
  throw Error('Missing released soundtrack or effects in public/mix')
await encode('star.svg')
// The portrait and favicon already go directly into the HTML. Keep them out of the
// texture/audio lookup so the portable file doesn't carry a second copy.
const runtimeFiles={...files}
delete runtimeFiles['art/riven.webp']
delete runtimeFiles['star.svg']
const bundle=await build({
  configFile:false,base:'./',logLevel:'error',
  define:{__GAME_FILES__:"globalThis.__GAME_FILES__"},
  build:{write:false,target:'esnext',assetsInlineLimit:100000,rollupOptions:{output:{inlineDynamicImports:true}}}
})
const data=bundle.output
// The standalone build needs a modern WebGL 2 browser. Keep the WOFF2
// version of each face and omit the duplicate legacy WOFF fallback.
const css=data.find(o=>o.fileName.endsWith('.css')).source.replace(/,url\(data:font\/woff;[^)]+\) format\("woff"\)/g,'')
const js=data.find(o=>o.type==='chunk').code
// Only compress code. Keep artwork and recordings available by asset URL.
const moduleCode='document.querySelector("#initial").textContent='+JSON.stringify(css)+';\n'+js
// Four bytes per five printable characters. Keep backslashes, quotes, and
// HTML open brackets out of the string literal, including closing tags.
const alphabet=Array.from({length:94},(_,i)=>String.fromCharCode(i+33))
  .filter(c=>!['"',"'",'<','\\','.'].includes(c)).slice(0,85).join('')
const compressed=gzipSync(moduleCode,{level:9})
compressed[9]=255 // Portable gzip header, identical on macOS and Linux
const data85=Buffer.concat([compressed,Buffer.alloc(3)])
let packed=''
for(let i=0;i<compressed.length;i+=4){
  let word=data85.readUInt32BE(i),group=''
  for(let j=0;j<5;j++){
    group=alphabet[word%85]+group
    word=Math.floor(word/85)
  }
  packed+=group
}
const bootstrap=`
globalThis.__GAME_FILES__=${JSON.stringify(runtimeFiles)};
try{
  const data="${packed}",chars="${alphabet}",digits=new Uint8Array(128);
  for(let i=0;i<chars.length;i++)digits[chars.charCodeAt(i)]=i;
  const view=new DataView(new ArrayBuffer(data.length/5*4));
  for(let i=0;i<data.length;){
    let word=0,offset=i/5*4;
    for(let j=0;j<5;j++)word=word*85+digits[data.charCodeAt(i++)];
    view.setUint32(offset,word);
  }
  const bytes=new Uint8Array(view.buffer,0,${compressed.length});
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
if(publicBuild)await mkdir('docs',{recursive:true})
await writeFile(output,html)
console.log('Created '+output+' ('+(Buffer.byteLength(html)/1048576).toFixed(2)+' MiB)')
