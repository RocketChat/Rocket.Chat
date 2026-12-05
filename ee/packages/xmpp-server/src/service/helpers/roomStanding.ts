import type { IRoom, IRoomXMPPHostedMuc, ISubscription } from '@rocket.chat/core-typings';

import type { MucRoomSettings, MucStanding } from '../../muc/standing';

/** The settings of a hosted room that decide who may speak in it */
export type HostedRoomVoice = Pick<IRoom, 'ro' | 'muted' | 'unmuted'>;

/** A member's standing in a hosted room as Rocket.Chat holds it: their room roles and whether they may speak (fmn-spiral-6 managed-rooms R5, R6) */
export function memberStanding(room: HostedRoomVoice, username: string, roles: ISubscription['roles'] = []): MucStanding {
	let affiliation: MucStanding['affiliation'] = 'member';
	if (roles.includes('owner')) {
		affiliation = 'owner';
	} else if (roles.includes('moderator')) {
		affiliation = 'admin';
	}
	const voice = room.ro ? !!room.unmuted?.includes(username) : !room.muted?.includes(username);
	return { affiliation, voice };
}

/** A hosted room's type as its Rocket.Chat settings give it (R1, R4) */
export function hostedRoomSettings(
	room: Pick<IRoom, 'ro' | 'joinCodeRequired'> & Pick<IRoomXMPPHostedMuc, 'xmppFederation'>,
): MucRoomSettings {
	return {
		passwordProtected: !!room.joinCodeRequired,
		moderated: !!room.ro,
		whois: room.xmppFederation.whois ?? 'anyone',
	};
}
