// Tiled JSON -> canonical Pack (skeleton)
export function tiledToPack(tiledJson, opts={}){
  const pack = { meta: { name: tiledJson?.properties?.title || 'Tiled Import', seed: opts.seed||1337, mode: 'test' }, levels: [] };
  pack.levels.push({
    meta:{name:'L0 from Tiled'},
    physics:{engine:'arcade',gravityY:800},
    spawn:{x:64,y:64},
    platforms:[{x:0,y:200,w:400,h:24}],
    goal:{x:360,y:120},
    doors:[], triggers:[], enemies:[], collectibles:[]
  });
  return pack;
}
