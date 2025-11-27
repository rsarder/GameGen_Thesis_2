// Example behaviour: TimedToggle
import { Registry } from './registry.js';
Registry.registerBehavior('TimedToggle', {
  attach(entity, params, ctx){
    const period = Math.max(200, params?.periodMs||1500);
    let t = 0;
    return {
      update(dt){
        t += dt;
        if (t >= period){
          t = 0;
          try {
            if (entity && entity.body) entity.body.enable = !entity.body.enable;
          } catch(e){}
        }
      }
    }
  }
});
