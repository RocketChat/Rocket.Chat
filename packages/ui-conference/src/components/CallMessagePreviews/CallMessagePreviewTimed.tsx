import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { useEffect } from 'react';

import CallMessagePreview from './CallMessagePreview.js';
import type { CallMessagePreviewProps } from './CallMessagePreview.js';
import { useFocusHandoff } from '../../hooks/useFocusHandoff.js';
import { MESSAGE_PREVIEW_VISIBLE_MS } from '../../lib/constants.js';

export type CallMessagePreviewTimedProps = Omit<CallMessagePreviewProps, 'ref'> & {
	/** While true the preview stays; letting go gives it its whole time again. */
	held: boolean;
	onExpire: () => void;
	/** Where the keyboard's focus goes when the preview leaves with it and no other preview is there to take it. */
	onFocusLeave: () => void;
};

/** A chat message previewed over the call for a while. Leaving, it passes the focus on to the preview next to it. */
const CallMessagePreviewTimed = ({ held, onExpire, onFocusLeave, ...props }: CallMessagePreviewTimedProps) => {
	const expire = useStableCallback(onExpire);
	const focusHandoffRef = useFocusHandoff(onFocusLeave);

	useEffect(() => {
		if (held) {
			return;
		}

		const timer = setTimeout(expire, MESSAGE_PREVIEW_VISIBLE_MS);
		return () => clearTimeout(timer);
	}, [held, expire]);

	return <CallMessagePreview ref={focusHandoffRef} {...props} />;
};

export default CallMessagePreviewTimed;
