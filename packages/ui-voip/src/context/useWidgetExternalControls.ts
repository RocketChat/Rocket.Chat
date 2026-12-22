import { useCallback } from 'react';

import { getEndCall } from '../utils/instanceControlsGetters';
import type { PeerInfo } from './definitions';
import { useMediaCallInstance } from './MediaCallInstanceContext';

export const useWidgetExternalControls = () => {
	const { instance, openWidget, closeWidget, targetWidgetVisibility } = useMediaCallInstance();

	const toggleWidget = useCallback(
		(peerInfo?: PeerInfo) => {
			if (targetWidgetVisibility === 'closed') {
				openWidget(peerInfo);
				return;
			}
			closeWidget();
		},
		[closeWidget, openWidget, targetWidgetVisibility],
	);

	const endCall = useCallback(() => getEndCall(instance)(), [instance]);

	return { toggleWidget, endCall, openWidget };
};
