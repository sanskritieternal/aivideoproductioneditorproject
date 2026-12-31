/**
 * Ambient occlusion and bloom for a set that has a render quality, used by the viewport in Rendered
 * shading and by rendered reference frames. A set without a quality gets neither.
 */
import * as THREE from 'three';
import { SSAOPass } from 'three/examples/jsm/postprocessing/SSAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { getRenderQualitySettings, type RenderQuality } from '../utils/setDesignRender.ts';

export const createQualityPasses = (scene: THREE.Scene, camera: THREE.Camera, width: number, height: number) => {
  const ssao = new SSAOPass(scene, camera as THREE.PerspectiveCamera, width, height);
  const bloom = new UnrealBloomPass(new THREE.Vector2(width, height), 0, 0, 1);
  ssao.enabled = false;
  bloom.enabled = false;
  return {
    ssao,
    bloom,
    /** Set the passes for this frame; null quality turns both off. */
    apply(quality: RenderQuality | null, view: THREE.Camera) {
      bloom.enabled = !!quality;
      ssao.enabled = false;
      if (!quality) return;
      const settings = getRenderQualitySettings(quality);
      bloom.strength = settings.bloomStrength;
      bloom.radius = settings.bloomRadius;
      bloom.threshold = settings.bloomThreshold;
      // The occlusion pass reads depth as a perspective camera; an orthographic view goes without it.
      const lens = view as THREE.PerspectiveCamera;
      if (!settings.ambientOcclusion || !lens.isPerspectiveCamera) return;
      ssao.enabled = true;
      ssao.camera = lens;
      ssao.kernelRadius = settings.aoKernelRadius;
      // The shader compares depths as a share of the near-to-far range.
      const range = lens.far - lens.near;
      ssao.minDistance = settings.aoMinDistance / range;
      ssao.maxDistance = settings.aoMaxDistance / range;
      const uniforms = ssao.ssaoMaterial.uniforms;
      uniforms.cameraNear.value = lens.near;
      uniforms.cameraFar.value = lens.far;
      uniforms.cameraProjectionMatrix.value.copy(lens.projectionMatrix);
      uniforms.cameraInverseProjectionMatrix.value.copy(lens.projectionMatrixInverse);
      ssao.depthRenderMaterial.uniforms.cameraNear.value = lens.near;
      ssao.depthRenderMaterial.uniforms.cameraFar.value = lens.far;
    },
    dispose() { ssao.dispose(); bloom.dispose(); },
  };
};
