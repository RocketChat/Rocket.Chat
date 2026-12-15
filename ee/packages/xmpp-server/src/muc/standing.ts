import type { MucAffiliation, MucRole } from './stanzas';

/** What an occupant may do in a room: their affiliation, and whether they may speak (fmn-spiral-6 managed-rooms R5, R6) */
export type MucStanding = { affiliation: MucAffiliation; voice?: boolean };

/** Who may see an occupant's real JID: everyone in a non-anonymous room, moderators in a semi-anonymous one (R4) */
export type MucWhois = 'anyone' | 'moderators';

/** How a hosted room is set up, as its disco#info describes it (R1; `description`: fmn-spiral-6 server-info R1) */
export type MucRoomSettings = {
	passwordProtected?: boolean;
	moderated?: boolean;
	whois?: MucWhois;
	description?: string;
	temporary?: boolean;
};

/** The role an occupant holds: owners and admins moderate, anyone else speaks unless their voice was taken (R6) */
export function roleOf({ affiliation, voice = true }: MucStanding): MucRole {
	if (affiliation === 'owner' || affiliation === 'admin') {
		return 'moderator';
	}
	return voice ? 'participant' : 'visitor';
}

/** Whether a recipient with `viewerRole` may see other occupants' real JIDs (R4) */
export function seesRealJids(whois: MucWhois | undefined, viewerRole: MucRole): boolean {
	return whois !== 'moderators' || viewerRole === 'moderator';
}
