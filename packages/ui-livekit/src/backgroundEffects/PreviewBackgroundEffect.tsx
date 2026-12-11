import { BackgroundEffectProvider } from '@rocket.chat/ui-conference/window';
import type { ReactNode } from 'react';

import { useBackgroundEffect } from './useBackgroundEffect.js';
import type { PreviewVideo } from '../usePreviewVideoTrack.js';

export type PreviewBackgroundEffectProps = { preview: PreviewVideo; children: ReactNode };

const PreviewBackgroundEffect = ({ preview, children }: PreviewBackgroundEffectProps) => {
	const { selection } = useBackgroundEffect({ track: preview.track });

	return <BackgroundEffectProvider value={selection}>{children}</BackgroundEffectProvider>;
};

export default PreviewBackgroundEffect;
