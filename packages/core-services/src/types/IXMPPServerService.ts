import type { IMessage, IRoom, ISecurityLabel, IUser, IXmppForm } from '@rocket.chat/core-typings';

/** Why a request to another XMPP server was not made, or what it answered instead (fmn-spiral-6 remote-rooms R1, R4, R6, R10) */
export type XmppRemoteRefusalReason =
	| 'federation-off'
	| 'invalid-address'
	| 'own-domain'
	| 'domain-not-allowed'
	| 'not-cleared'
	| 'not-found'
	| 'password-required'
	| 'wrong-password'
	| 'refused'
	| 'no-search'
	| 'timeout'
	| 'unreachable';

/** A refusal; `condition` is the stanza error the remote server answered with, when it answered with one */
export type XmppRemoteRefusal = { ok: false; reason: XmppRemoteRefusalReason; condition?: string };

/** A room hosted on another server, as its service lists and describes it; `joined` names its mirror when the user is in it */
export type XmppRemoteRoom = {
	jid: string;
	name?: string;
	description?: string;
	occupants?: number;
	membersOnly?: boolean;
	passwordProtected?: boolean;
	moderated?: boolean;
	joined?: { rid: string; name: string };
};

export type XmppRemoteRoomJoin = { ok: true; rid: string; name: string; alreadyMember: boolean } | XmppRemoteRefusal;

export type XmppRemoteRoomList =
	| { ok: true; service: string; rooms: XmppRemoteRoom[]; next?: string; truncated: boolean }
	| XmppRemoteRefusal;

/** A field of another server's user search form */
export type XmppUserSearchField = { var: string; label?: string; type: string; required: boolean };

export type XmppUserSearchForm = { ok: true; service: string; instructions?: string; fields: XmppUserSearchField[] } | XmppRemoteRefusal;

export type XmppUserSearchResults =
	| {
			ok: true;
			service: string;
			columns: Array<{ var: string; label?: string }>;
			users: Array<{ jid: string; fields: Record<string, string> }>;
	  }
	| XmppRemoteRefusal;

/** What an administrator gives to publish or edit a form (fmn-spiral-6 pubsub-forms R11) */
export type XmppFormInput = Pick<IXmppForm, 'slug' | 'title' | 'rid' | 'fields'> & { description?: string };

/**
 * Why a form or a completed form was refused: `detail` names what is wrong, or the error code a refused label came
 * with; `field` names the field of a definition at fault
 */
export type XmppFormRefusal = {
	ok: false;
	reason: 'invalid-slug' | 'slug-taken' | 'invalid-definition' | 'invalid-room' | 'not-found' | 'invalid-form' | 'refused';
	detail?: string;
	field?: string;
};

export type XmppFormOutcome = { ok: true; form: IXmppForm } | XmppFormRefusal;

export type XmppFormSubmission = { ok: true; mid: string } | XmppFormRefusal;

export interface IXMPPServerService {
	/** Relays a message saved in an XMPP-federated room to its remote recipients. */
	sendMessage(message: IMessage, room: IRoom, user: IUser): Promise<void>;
	/** Tells the remote recipients of a message its author deleted to remove it too (XEP-0424). */
	retractMessage(message: IMessage, room: IRoom, user: IUser): Promise<void>;
	/** Makes a newly created hosted room reachable over XMPP. */
	registerHostedRoom(room: IRoom): Promise<void>;
	/** Sends a MUC invitation for a hosted room to a remote XMPP user. */
	inviteToHostedRoom(rid: string, inviterId: string, jid: string): Promise<void>;
	/** Publishes a local member of a hosted room as a virtual MUC occupant. */
	addHostedRoomMember(rid: string, userId: string): Promise<void>;
	/** Withdraws a member from a hosted room: local occupants go offline, remote ones are kicked. */
	removeHostedRoomMember(rid: string, userId: string): Promise<void>;
	/** Joins a remote MUC on behalf of a local user; an existing session is reused. */
	joinRemoteMUC(userId: string, rid: string): Promise<void>;
	/** Leaves a remote MUC on behalf of a local user who left the mirrored room. */
	leaveRemoteMUC(userId: string, rid: string): Promise<void>;
	/** Creates or refreshes the local record of each remote XMPP user. */
	ensureXMPPUsersExistLocally(jids: string[]): Promise<void>;
	/** Whether the FMN Spiral 6 profile is on, and every setting that keeps the workspace from it */
	fmnProfileStatus(): Promise<{ on: boolean; deviations: { id: string; detail: string }[] }>;
	/** Joins a local user into a room on another server by its address, with the room's password when it has one */
	joinRemoteRoomByAddress(userId: string, roomJid: string, password?: string): Promise<XmppRemoteRoomJoin>;
	/** Lists the rooms of another server's conference service, or of the one a server names */
	browseRemoteRooms(userId: string, address: string, after?: string): Promise<XmppRemoteRoomList>;
	/** The user search form of another server, or of the search service it names */
	remoteUserSearchForm(address: string): Promise<XmppUserSearchForm>;
	/** Searches another server's users with the fields of its search form */
	searchRemoteUsers(address: string, fields: Record<string, string>): Promise<XmppUserSearchResults>;
	/** Publishes a form, or edits the one `formId` names under a new template version (fmn-spiral-6 pubsub-forms R11) */
	saveXmppForm(actor: IXmppForm['updatedBy'], input: XmppFormInput, formId?: string): Promise<XmppFormOutcome>;
	/** Publishes the SITREP-style test form into a room (R12) */
	importXmppTestForm(actor: IXmppForm['updatedBy'], rid: string): Promise<XmppFormOutcome>;
	/** Retracts a form: its nodes go, its room and completed forms stay; false when there is no such form (R11) */
	retractXmppForm(formId: string): Promise<boolean>;
	/** Fills in a form as a user who may post in its room, with the label they chose (R9) */
	submitXmppForm(
		userId: string,
		formId: string,
		values: Record<string, string[]>,
		securityLabel?: ISecurityLabel,
	): Promise<XmppFormSubmission>;
}
