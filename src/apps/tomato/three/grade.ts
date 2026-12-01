import * as THREE from 'three';

/**
 * The scene's color grade, folded into tone mapping (no extra render pass): Khronos PBR Neutral, then shadows
 * lifted a touch toward a cool neutral and a hair less saturation, like the reference's filmic look.
 * Only Tomato draws with three.js, so patching the shared chunk once is safe.
 */
const GRADE = `vec3 CustomToneMapping( vec3 color ) {
  color = NeutralToneMapping( color );
  color += vec3( 0.0034, 0.0037, 0.0046 ) * ( 1.0 - color );
  float l = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
  return mix( vec3( l ), color, 0.94 );
}`;

const chunk = THREE.ShaderChunk as unknown as Record<string, string>;
if (!chunk.tonemapping_pars_fragment.includes('0.0034')) {
  chunk.tonemapping_pars_fragment = chunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', GRADE);
}

export const TONE_MAPPING = THREE.CustomToneMapping;
