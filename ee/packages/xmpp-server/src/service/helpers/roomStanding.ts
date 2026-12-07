import { isBannedSubscription } from '@rocket.chat/core-typings';
import type { IRoom, IRoomXMPPHostedMuc, ISubscription } from '@rocket.chat/core-typings';

import type { MucListAffiliation } from '../../muc/admin';
import type { MucRoomConfigChange } from '../../muc/owner';
import type { MucRoomSettings, MucStanding } from '../../muc/standing';

/** The settings of a hosted room that decide who may speak in it */
export type HostedRoomVoice = Pick<IRoom, 'ro' | 'muted' | 'unmuted'>;

/** A user's affiliation with a room from their subscription to it: none without one, outcast when banned (fmn-spiral-6 managed-rooms R5) */
export function affiliationOf(subscription: Pick<ISubscription, 'roles' | 'status'> | null | undefined): MucListAffiliation {
	if (!subscription) {
		return 'none';
	}
	if (isBannedSubscription(subscription)) {
		return 'outcast';
	}
	if (subscription.roles?.includes('owner')) {
		return 'owner';
	}
	return subscription.roles?.includes('moderator') ? 'admin' : 'member';
}

/** A member's standing in a hosted room as Rocket.Chat holds it: their room roles and whether they may speak (R5, R6) */
export function memberStanding(room: HostedRoomVoice, username: string, roles: ISubscription['roles'] = []): MucStanding {
	const affiliation = affiliationOf({ roles }) as MucStanding['affiliation'];
	const voice = room.ro ? !!room.unmuted?.includes(username) : !room.muted?.includes(username);
	return { affiliation, voice };
}

/** A hosted room's type and description as its Rocket.Chat settings give them (R1, R4; fmn-spiral-6 server-info R1) */
export function hostedRoomSettings(
	room: Pick<IRoom, 'ro' | 'joinCodeRequired' | 'description'> & Pick<IRoomXMPPHostedMuc, 'xmppFederation'>,
): MucRoomSettings {
	return {
		passwordProtected: !!room.joinCodeRequired,
		moderated: !!room.ro,
		whois: room.xmppFederation.whois ?? 'anyone',
		...(room.description && { description: room.description }),
		...(room.xmppFederation.temporary && { temporary: true }),
	};
}

/** The Rocket.Chat settings an owner's form changes, as the room service saves them */
export type RoomSettingsChange = Partial<{
	roomName: string;
	roomDescription: string;
	roomType: 'c' | 'p';
	readOnly: boolean;
	joinCode: string;
}>;

/**
 * The Rocket.Chat settings an owner's submitted form changes, leaving out what already holds. A password applies to a public
 * room only, or under the FMN profile to a members-only one too, and protecting a room needs one (fmn-spiral-6 managed-rooms R11, R14).
 */
export function roomSettingsChange(
	room: Pick<IRoom, 't' | 'name' | 'fname' | 'description' | 'ro' | 'joinCodeRequired'>,
	change: MucRoomConfigChange,
	fmnProfile = false,
): RoomSettingsChange | { condition: 'not-acceptable'; text: string } {
	let roomType = room.t;
	if (change.public !== undefined) {
		roomType = change.public ? 'c' : 'p';
	}
	const protect = change.passwordProtected ?? (change.password ? true : undefined);
	if (protect && roomType !== 'c' && !fmnProfile) {
		return { condition: 'not-acceptable', text: 'Only a public room takes a password' };
	}
	if (protect && !change.password && !room.joinCodeRequired) {
		return { condition: 'not-acceptable', text: 'A password protected room needs a password' };
	}
	return {
		...(change.name !== undefined && change.name !== (room.fname ?? room.name) && { roomName: change.name }),
		...(change.description !== undefined && change.description !== (room.description ?? '') && { roomDescription: change.description }),
		...(roomType !== room.t && { roomType: roomType as 'c' | 'p' }),
		...(change.moderated !== undefined && change.moderated !== !!room.ro && { readOnly: change.moderated }),
		...(protect && change.password && { joinCode: change.password }),
		...(protect === false && room.joinCodeRequired && { joinCode: '' }),
	};
}
