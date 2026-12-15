// The portable build substitutes a self-contained URL collection at build time.
export function assetUrl(name) {
  if(typeof __GAME_FILES__!=='undefined')return __GAME_FILES__[name]
  return import.meta.env.BASE_URL+name
}
