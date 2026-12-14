export const hasSamples = typeof __HAS_SAMPLES__ !== 'undefined' && __HAS_SAMPLES__

// The portable build substitutes a self-contained URL collection at build time.
export function assetUrl(name) {
  if(typeof __GAME_FILES__!=='undefined')return __GAME_FILES__[name]
  return import.meta.env.BASE_URL+name
}
