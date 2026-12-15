import {readdirSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'

export default {
  plugins:[{
    name:'offline-game',
    configureServer(server){
      // Vite normally serves every file under public/ during development.
      server.middlewares.use((req,res,next)=>{
        let path
        try{path=new URL(decodeURIComponent(req.url),'http://localhost').pathname}catch{return next()}
        if(/\/audio\//i.test(path))return res.writeHead(404).end()
        next()
      })
    },
    generateBundle(){
      const emit=(fileName,source=readFileSync('public/'+fileName))=>this.emitFile({type:'asset',fileName,source})
      // Avoid copying the private public/audio folder into local previews.
      for(const file of ['THIRD_PARTY_NOTICES.txt','aw-192.png','aw-512.png','last-train.jpg','manifest.webmanifest','star.svg'])emit(file)
      const game=readFileSync('docs/index.html')
      if(!game.includes('globalThis.__GAME_FILES__=')||!game.includes('id="third-party-notices"')||
         !game.includes('id="game"')||!game.includes('"mix/foley-'))throw Error('Rebuild the standalone game first')
      for(const [dir,ext] of [['art','.webp'],['mix','.mp3']]){
        for(const name of readdirSync('public/'+dir)){
          if(name.startsWith('.')||!name.endsWith(ext))continue
          const file=dir+'/'+name
          if(dir==='mix'&&!game.includes('"'+file+'":"data:audio/mpeg;base64,'))throw Error(file+' missing from offline game')
          emit(file)
        }
      }
      emit('Astral-Wake.html',game)
      const hash=createHash('sha256').update(game).digest('base64')
      emit('aw-sw.js',readFileSync('public/aw-sw.js','utf8').replace('__AW_DIGEST__',hash))
    },
  }],
  base: './',
  optimizeDeps:{entries:['index.html'],include:['three','three/addons/objects/Reflector.js','three/addons/utils/BufferGeometryUtils.js','three/addons/postprocessing/EffectComposer.js','three/addons/postprocessing/RenderPass.js','three/addons/postprocessing/UnrealBloomPass.js','three/addons/postprocessing/OutputPass.js']},
  build: {copyPublicDir:false,target:'esnext',rollupOptions:{output:{manualChunks:{three:['three']}}}}
}
