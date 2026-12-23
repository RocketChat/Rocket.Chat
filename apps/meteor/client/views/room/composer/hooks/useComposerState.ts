import type { ISubscription } from '@rocket.chat/core-typings';
import { isOmnichannelRoom, isRoomFederated, isRoomNativeFederated, isRoomXMPPFederated } from '@rocket.chat/core-typings';
import { usePermission, useSetting } from '@rocket.chat/ui-contexts';

import { useAirGappedRestriction } from '../../../../hooks/useAirGappedRestriction';
import { useRoom } from '../../contexts/RoomContext';
import { useIsRoomAbacLocked } from '../../hooks/useIsRoomAbacLocked';
import { useIsSelecting } from '../../MessageList/contexts/SelectedMessagesContext';
import type { ComposerState } from '../lib/composerState';
import { resolveComposerState } from '../lib/composerState';
import { useMessageComposerIsAnonymous } from './useMessageComposerIsAnonymous';
import { useMessageComposerIsArchived } from './useMessageComposerIsArchived';
import { useMessageComposerIsBlocked } from './useMessageComposerIsBlocked';
import { useMessageComposerIsReadOnly } from './useMessageComposerIsReadOnly';

/** Answers what the composer is for in this room right now, so a composer only has to draw it. */
export const useComposerState = (subscription?: ISubscription): ComposerState => {
	const room = useRoom();

	const canJoinWithoutCode = usePermission('join-without-join-code');
	const xmppServerEnabled = useSetting('XMPP_Server_Enabled', false);
	const [isAirGappedRestricted] = useAirGappedRestriction();
	const isAnonymous = useMessageComposerIsAnonymous();
	const isReadOnly = useMessageComposerIsReadOnly(room);
	const isArchived = useMessageComposerIsArchived(room, subscription);
	const isBlockedOrBlocker = useMessageComposerIsBlocked({ subscription });
	const isSelectingMessages = useIsSelecting();
	const isAbacLocked = useIsRoomAbacLocked(room._id, room);

	return resolveComposerState({
		isAirGappedRestricted: Boolean(isAirGappedRestricted),
		isOmnichannel: isOmnichannelRoom(room),
		isFederation: isRoomFederated(room),
		isFederationBlocked: !isRoomNativeFederated(room),
		isXMPPOff: isRoomXMPPFederated(room) && !xmppServerEnabled,
		isAnonymous: Boolean(isAnonymous),
		isReadOnly: Boolean(isReadOnly),
		isArchived: Boolean(isArchived),
		isAbacLocked: Boolean(isAbacLocked),
		mustJoinWithCode: !subscription && Boolean(room.joinCodeRequired) && !canJoinWithoutCode,
		isBlockedOrBlocker: Boolean(isBlockedOrBlocker),
		isSelectingMessages: Boolean(isSelectingMessages),
	});
};
