import React from 'react';
import { Composition } from 'remotion';
import { StarmapDemo } from './Video';
import tl from './timeline.json';

export const RemotionRoot: React.FC = () => (
  <Composition id="StarmapDemo" component={StarmapDemo} durationInFrames={tl.total} fps={30} width={1920} height={1080} />
);
