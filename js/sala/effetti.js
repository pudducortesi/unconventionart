// Solo sul computer: occlusione ambientale in tempo reale (N8AO) sopra la luce cotta, per i contatti fini
// (sedie, gambe dei tavoli, figurine). Sul telefono non si scarica nemmeno: lì vale solo la luce cotta.
import * as T from '../../vendor/three.module.js';
import { N8AOPass } from 'n8ao';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export function creaEffetti(renderer, scene, camera) {
  const composer = new EffectComposer(renderer, new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: 4 }));
  const ao = new N8AOPass(scene, camera, 1, 1);
  ao.setQualityMode('Medium');
  Object.assign(ao.configuration, { aoRadius: 0.6, distanceFalloff: 0.8, intensity: 2.6, halfRes: true, depthAwareUpsampling: true, gammaCorrection: false, transparencyAware: false, screenSpaceRadius: false, color: new T.Color(0.12, 0.1, 0.08) });
  composer.addPass(ao); composer.addPass(new OutputPass());
  const size = new T.Vector2();
  let w = 0, h = 0, dpr = 0;
  return {
    render() {
      renderer.getSize(size);
      if (renderer.getPixelRatio() !== dpr) { dpr = renderer.getPixelRatio(); composer.setPixelRatio(dpr); }
      if (size.x !== w || size.y !== h) { w = size.x; h = size.y; composer.setSize(w, h); }
      composer.render();
    },
  };
}
