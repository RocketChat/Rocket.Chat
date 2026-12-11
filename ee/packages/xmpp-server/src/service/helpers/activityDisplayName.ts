import type { IUser } from '@rocket.chat/core-typings';

import { perRoomOccupantJid } from './remoteRoom';
import { normalizeRoomJid, normalizeUserBareJid } from '../../jid/normalize';

export type ActivityNamedUser = Pick<IUser, 'username' | 'name'>;

/** The name the activity stream shows a user typing under, the one their own client would report: their name where the workspace shows real names (`UI_Use_Real_Name`), their username otherwise. */
export function activityDisplayName(user: ActivityNamedUser, useRealName: boolean): string | undefined {
	return useRealName ? user.name || user.username : user.username;
}

/** The record remote-muc R6 would create for a remote room's occupant who has none yet, which their typing is shown as without creating it (chat-states R10). */
export function remoteOccupantRecord({
	roomJid,
	nick,
	fromJid,
}: {
	roomJid: string;
	nick: string;
	fromJid?: string;
}): Required<ActivityNamedUser> {
	return {
		username: fromJid ? normalizeUserBareJid(fromJid) : perRoomOccupantJid(nick, normalizeRoomJid(roomJid)),
		name: nick,
	};
}
