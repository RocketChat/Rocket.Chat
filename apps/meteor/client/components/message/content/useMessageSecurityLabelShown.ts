import { roomTakesSecurityLabels } from '@rocket.chat/core-typings';
import type { IMessage } from '@rocket.chat/core-typings';
import { useSetting } from '@rocket.chat/ui-contexts';
import { useContext } from 'react';

import { RoomContext } from '../../../views/room/contexts/RoomContext';

/**
 * Whether a message shows a security label tag: its own label wherever labels are on, or "No label" in a room that
 * labels its messages.
 */
export const useMessageSecurityLabelShown = (message: Pick<IMessage, 'securityLabel'>): boolean => {
	const enabled = useSetting('ABAC_Security_Labels_Enabled', false);
	const room = useContext(RoomContext)?.room;
	const roomLabelled = !!room && roomTakesSecurityLabels(room);
	return enabled && (Boolean(message.securityLabel) || roomLabelled);
};
