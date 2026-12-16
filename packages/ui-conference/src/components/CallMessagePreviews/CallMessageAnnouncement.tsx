import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { useEffect } from 'react';

import { MESSAGE_ANNOUNCEMENT_MS } from '../../lib/constants.js';

export type CallMessageAnnouncementProps = {
	children: string;
	onExpire: () => void;
};

/** A chat message as a screen reader's log holds it: there to be read out, then gone. */
const CallMessageAnnouncement = ({ children, onExpire }: CallMessageAnnouncementProps) => {
	const expire = useStableCallback(onExpire);

	useEffect(() => {
		const timer = setTimeout(expire, MESSAGE_ANNOUNCEMENT_MS);
		return () => clearTimeout(timer);
	}, [expire]);

	return <p>{children}</p>;
};

export default CallMessageAnnouncement;
