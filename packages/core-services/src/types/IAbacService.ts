import type {
	IAbacAttributeDefinition,
	IAbacAssignableAttribute,
	IAbacAttribute,
	IAbacMembershipPreview,
	IAbacRoomMembershipPreview,
	AbacMembershipGroup,
	AbacPreviewCursor,
	IRoom,
	IRoomAbacRedaction,
	IUser,
	AbacAccessOperation,
	AbacObjectType,
	ILDAPEntry,
	AbacUserIdentifiers,
	MinimalApp,
	ISecurityLabel,
	ISecurityReaderAccess,
	IRoomSecurityLabels,
	SecurityLabelDescription,
	IXmppPeerClearance,
	XmppMessageDecision,
	SecurityLabelOptions,
	SecurityLabelledFields,
	IAbacSecurityPolicy,
	AbacSecurityPolicyCheck,
	AbacSecurityPolicySummary,
} from '@rocket.chat/core-typings';

/**
 * Who may read a security label: `noAnswer` lists the people no decision could be made for, which callers treat as
 * a refusal for sends, joins and invites and as an omission for reads.
 */
export type SecurityLabelAccess = { permit: string[]; deny: string[]; noAnswer: string[] };

export type AbacActor = Pick<IUser, '_id' | 'name'> & { username: NonNullable<IUser['username']> };

export type AbacCreationAttributesDenialReason = 'invalid' | 'not-entitled' | 'creator-not-admitted' | 'unavailable' | 'inconclusive';

export type AbacCreationAttributesResult =
	| { allowed: true; attributes: IAbacAttributeDefinition[] }
	| { allowed: false; reason: AbacCreationAttributesDenialReason; code: string; key?: string; attributes?: IAbacAttributeDefinition[] };

export type AbacMembershipPreviewResult =
	| { allowed: true; preview: IAbacMembershipPreview }
	| Extract<AbacCreationAttributesResult, { allowed: false }>;

export type AbacUsersAllowedInRoomResult = { allowed: true; userIds: string[] } | { allowed: false; reason: 'unavailable'; code: string };

export type AbacRoomAttributesGrant = 'manage-abac-admin-rooms' | 'edit-room-abac-attributes';

export type AbacRoomMembershipPreviewPage = {
	filter?: string;
	after?: AbacPreviewCursor;
	group?: AbacMembershipGroup;
};

export interface IAbacService {
	addAbacAttribute(attribute: IAbacAttributeDefinition, actor: AbacActor | undefined): Promise<void>;
	listAbacAttributes(
		filters?: {
			key?: string;
			values?: string;
			offset?: number;
			count?: number;
		},
		actor?: AbacActor,
	): Promise<{ attributes: Pick<IAbacAttribute, '_id' | 'key' | 'values'>[]; offset: number; count: number; total: number }>;
	listAbacAttributeKeys(actor?: AbacActor): Promise<string[]>;
	listAbacRooms(
		filters?: {
			offset?: number;
			count?: number;
			filter?: string;
			filterType?: 'all' | 'roomName' | 'attribute' | 'value';
		},
		actor?: AbacActor,
	): Promise<{ rooms: Array<IRoom & IRoomAbacRedaction>; offset: number; count: number; total: number }>;
	scopeRoomsForAdmin<T extends Pick<IRoom, '_id' | 'abacAttributes'>>(rooms: T[], actor: AbacActor): Promise<Array<T & IRoomAbacRedaction>>;
	updateAbacAttributeById(_id: string, update: { key?: string; values?: string[] }, actor: AbacActor | undefined): Promise<void>;
	deleteAbacAttributeById(_id: string, actor: AbacActor | undefined): Promise<void>;
	getAbacAttributeById(_id: string, actor: AbacActor | undefined): Promise<{ key: string; values: string[] }>;
	isAbacAttributeInUseByKey(key: string): Promise<boolean>;
	validateCreationAttributes(
		attributes: Record<string, string[]>,
		actor: AbacActor,
		options: { creatorJoins: boolean },
	): Promise<AbacCreationAttributesResult>;
	listAssignableAttributes(actor: AbacActor): Promise<IAbacAssignableAttribute[]>;
	listRoomAssignableAttributes(rid: string, actor: AbacActor, grant: AbacRoomAttributesGrant): Promise<IAbacAssignableAttribute[]>;
	auditRoomAttributesAtCreation(
		room: Pick<IRoom, '_id' | 'name' | 'securityLabels'> & Required<Pick<IRoom, 'abacAttributes'>>,
		actor: AbacActor,
		app?: MinimalApp,
	): Promise<void>;
	auditRoomAttributesRemoved(room: Pick<IRoom, '_id' | 'name' | 'abacAttributes'>, actor: AbacActor): Promise<void>;
	previewCreationMembers(
		usernames: string[],
		attributes: Record<string, string[]>,
		actor: AbacActor,
		options: { creatorJoins: boolean },
	): Promise<AbacMembershipPreviewResult>;
	previewRoomMembers(
		rid: string,
		attributes: Record<string, string[]>,
		actor: AbacActor,
		page: AbacRoomMembershipPreviewPage,
		grant: AbacRoomAttributesGrant,
	): Promise<IAbacRoomMembershipPreview>;
	setRoomAbacAttributes(
		rid: string,
		attributes: Record<string, string[]>,
		actor: AbacActor | undefined,
		grant: AbacRoomAttributesGrant,
	): Promise<void>;
	removeRoomAbacAttribute(rid: string, key: string, actor: AbacActor | undefined): Promise<void>;
	addRoomAbacAttributeByKey(rid: string, key: string, values: string[], actor: AbacActor | undefined): Promise<void>;
	replaceRoomAbacAttributeByKey(rid: string, key: string, values: string[], actor: AbacActor | undefined): Promise<void>;
	checkUsernamesMatchAttributes(usernames: string[], attributes: IAbacAttributeDefinition[], object: IRoom): Promise<void>;
	filterUsersAllowedInRoom(
		userIds: string[],
		room: Pick<IRoom, '_id' | 'name' | 'abacAttributes'>,
		options?: { audit?: boolean },
	): Promise<string[]>;
	evaluateUsersAllowedInRoom(
		userIds: string[],
		room: Pick<IRoom, '_id' | 'name' | 'abacAttributes'>,
		options?: { audit?: boolean },
	): Promise<AbacUsersAllowedInRoomResult>;
	filterRoomsAllowedForUser(
		userId: string,
		rooms: Pick<IRoom, '_id' | 'name' | 'abacAttributes'>[],
		options?: { refreshAttributes?: boolean; audit?: boolean },
	): Promise<string[]>;
	canAccessObject(
		room: Pick<IRoom, '_id' | 't' | 'teamId' | 'prid' | 'abacAttributes'>,
		user: Pick<IUser, '_id'>,
		action: AbacAccessOperation,
		objectType: AbacObjectType,
	): Promise<boolean>;
	addSubjectAttributes(user: IUser, ldapUser: ILDAPEntry, map: Record<string, string>, actor: AbacActor | undefined): Promise<void>;
	evaluateRoomMembership(): Promise<void>;
	reevaluateUsers(identifiers: AbacUserIdentifiers): Promise<void>;
	getPDPHealth(): Promise<void>;
	isExternalAttributeStore(): Promise<boolean>;
	decideLabelAccess(userIds: string[], label: ISecurityLabel): Promise<SecurityLabelAccess>;
	getReaderAccess(userId: string): Promise<ISecurityReaderAccess | undefined>;
	assertLabelAllowed(params: { label: ISecurityLabel; senderId: string; room: Pick<IRoom, '_id' | 'abacAttributes'> }): Promise<void>;
	setRoomSecurityLabels(rid: string, securityLabels: IRoomSecurityLabels, actor: AbacActor): Promise<void>;
	getSecurityLabelOptions(rid: string, params: { senderId?: string; lang?: string }): Promise<SecurityLabelOptions>;
	describeSecurityLabel(label: ISecurityLabel, lang?: string): Promise<SecurityLabelDescription>;
	listXmppPeerClearances(): Promise<IXmppPeerClearance[]>;
	setXmppPeerClearance(domain: string, attributes: Record<string, string[]>, actor: AbacActor): Promise<IXmppPeerClearance>;
	removeXmppPeerClearance(domain: string, actor: AbacActor): Promise<void>;
	authorizeXmppMessage(params: {
		labels: string[];
		peerDomain: string;
		peerAttributes?: IAbacAttributeDefinition[];
		rid: string;
		replaces?: string;
	}): Promise<XmppMessageDecision>;
	xmppSubjectLabel(rid: string): Promise<string | undefined>;
	roomHeaderLabel(rid: string): Promise<ISecurityLabel | undefined>;
	xmppLabelCatalog(params: {
		rid?: string;
		peerAttributes?: IAbacAttributeDefinition[];
		lang?: string;
	}): Promise<Array<{ selector: string; default: boolean; label: string }> | undefined>;
	encodeXmppLabel(label: ISecurityLabel): Promise<string | undefined>;
	permittedXmppPeers(params: {
		label: string;
		peers: Array<{ domain: string; abacAttributes?: IAbacAttributeDefinition[] }>;
	}): Promise<string[]>;
	labelMessage(params: {
		label?: unknown;
		sender: Pick<IUser, '_id' | 'username'>;
		rid: string;
		quoted?: ISecurityLabel[];
	}): Promise<SecurityLabelledFields | undefined>;
	assertMessageEditAllowed(params: { label?: ISecurityLabel; editorId: string; quoted?: ISecurityLabel[] }): Promise<void>;
	getActiveSecurityPolicy(): Promise<Omit<IAbacSecurityPolicy, 'xml'> | null>;
	/** Whether messages can carry security labels: labels are turned on, under the local decision point, with a policy loaded. */
	areSecurityLabelsOn(): Promise<boolean>;
	checkSecurityPolicy(xml: string): Promise<AbacSecurityPolicyCheck>;
	activateSecurityPolicy(
		xml: string,
		actor: AbacActor,
		options?: { fileName?: string },
	): Promise<{ summary: AbacSecurityPolicySummary; removedValues: IAbacAttributeDefinition[] }>;
	deactivateSecurityPolicy(actor: AbacActor): Promise<void>;
}
