import { BackgroundEffectProvider } from '@rocket.chat/ui-conference/window';
import type { ReactNode } from 'react';

import type { PreviewVideo } from '../usePreviewVideoTrack.js';
import { useBackgroundEffect } from './useBackgroundEffect.js';

export type PreviewBackgroundEffectProps = { preview: PreviewVideo; children: ReactNode };

const PreviewBackgroundEffect = ({ preview, children }: PreviewBackgroundEffectProps) => {
	const { selection } = useBackgroundEffect({ track: preview.track });

	return <BackgroundEffectProvider value={selection}>{children}</BackgroundEffectProvider>;
};

export default PreviewBackgroundEffect;
