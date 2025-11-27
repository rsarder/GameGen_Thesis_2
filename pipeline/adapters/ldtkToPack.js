// LDtk -> canonical Pack (skeleton)
export function ldtkToPack(ldtkJson, opts={}){
  return {
    meta:{ name: ldtkJson?.jsonVersion ? 'LDtk Import' : 'LDtk', seed: opts.seed||1337, mode: 'test' },
    levels:[{
      meta:{name:'L0 from LDtk'},
      physics:{engine:'arcade',gravityY:800},
      spawn:{x:64,y:64},
      platforms:[{x:0,y:200,w:400,h:24}],
      goal:{x:360,y:120},
      doors:[], triggers:[], enemies:[], collectibles:[]
    }]
  };
}
