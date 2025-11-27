// MarioGPT grid -> canonical Pack (skeleton)
export function marioGptToPack(grid, opts={}){
  const length = Array.isArray(grid) ? grid[0]?.length || 800 : 800;
  return {
    meta:{ name:'MarioGPT Import', seed: opts.seed||1337, mode:'test' },
    levels:[{
      meta:{name:'L0 from MarioGPT'},
      physics:{engine:'arcade',gravityY:800},
      spawn:{x:64,y:64},
      platforms:[{x:0,y:200,w:Math.max(400, Math.min(1200, length*4)), h:24}],
      goal:{x:360,y:120},
      doors:[], triggers:[], enemies:[], collectibles:[]
    }]
  };
}
