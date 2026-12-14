import {existsSync} from 'node:fs'

export default {
  base: './',
  define: { __HAS_SAMPLES__: JSON.stringify(existsSync('public/audio/rain.mp3')) },
  optimizeDeps:{include:['three','three/addons/objects/Reflector.js','three/addons/utils/BufferGeometryUtils.js','three/addons/postprocessing/EffectComposer.js','three/addons/postprocessing/RenderPass.js','three/addons/postprocessing/UnrealBloomPass.js','three/addons/postprocessing/OutputPass.js']},
  build: {target: 'esnext', rollupOptions:{output:{manualChunks:{three:['three']}}}}
}
