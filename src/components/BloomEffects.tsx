import React from 'react';
import { EffectComposer, Bloom } from '@react-three/postprocessing';

export const BloomEffects: React.FC<{ intensity?: number }> = ({ intensity = 0.75 }) => (
  <EffectComposer multisampling={0}>
    <Bloom mipmapBlur luminanceThreshold={1} intensity={intensity} />
  </EffectComposer>
);

export default BloomEffects;
