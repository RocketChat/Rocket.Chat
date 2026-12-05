import type { AbacActor, AbacRoomMembershipPreviewPage } from '@rocket.chat/core-services';
import type {
	IAbacAttributeDefinition,
	IAbacRoomMembershipPreview,
	IRoom,
	ISecurityClearance,
	ISecurityLabel,
	ISecurityReaderAccess,
	IUser,
	AtLeast,
	SecurityLabelDescription,
	SecurityLabelOptions,
} from '@rocket.chat/core-typings';
import type { LabelViolation } from '@rocket.chat/security-labels';

export type IEntityIdentifier = { emailAddress: string } | { id: string };

export interface IGetDecisionBulkRequest {
	entityIdentifier: {
		entityChain: {
			entities: IEntityIdentifier[];
		};
	};
	action: { name: string };
	resources: Array<{
		ephemeralId: string;
		attributeValues: { fqns: string[] };
	}>;
}

export type Decision = 'DECISION_PERMIT' | 'DECISION_DENY' | 'DECISION_UNSPECIFIED';

export interface IResourceDecision {
	decision?: Decision;
	ephemeralResourceId?: string;
}

export interface IGetDecisionBulkResponse {
	decisionResponses?: Array<{
		resourceDecisions?: IResourceDecision[];
	}>;
}

/**
 * Who may read a label. `noAnswer` holds the people the PDP could not decide for, such as when no security
 * policy is loaded; callers refuse sends, joins and invites for them and omit the message from their reads.
 */
export type LabelAccessDecision = { permit: string[]; deny: string[]; noAnswer: string[] };

/** `no-answer`: no security policy is loaded or the decision failed */
export type LabelRefusal = 'no-answer' | 'invalid-label' | 'not-cleared' | 'not-allowed-in-room' | 'peer-not-cleared';

export type LabelCheck = { allowed: true } | { allowed: false; reason: LabelRefusal; violations?: LabelViolation[] };

export type ReevaluationUser = Pick<IUser, '_id' | 'emails' | 'username' | '__rooms'>;

export type EvaluableSubject = Pick<IUser, '_id' | 'username' | 'emails' | 'abacAttributes'>;

export type Evaluation = {
	compliant: string[];
	nonCompliant: string[];
	inconclusive: string[];
};

/**
 * How a room's attributes changed. `tightened`, when known, says whether the change can only admit fewer people,
 * which accounts for each attribute's rule.
 */
export type AttributeSetChange = { added: boolean; removed: boolean; tightened?: boolean };

export type RoomMembersPreview = Pick<IAbacRoomMembershipPreview, 'members' | 'checked' | 'total' | 'next'>;

export type NonCompliantPair = {
	user: Pick<IUser, '_id' | 'emails' | 'username'>;
	room: AtLeast<IRoom, '_id' | 'abacAttributes'>;
};

export interface IPolicyDecisionPoint {
	isAvailable(): Promise<boolean>;

	getHealthStatus(): Promise<void>;

	canAccessObject(
		room: AtLeast<IRoom, '_id' | 'abacAttributes'>,
		user: AtLeast<IUser, '_id'>,
	): Promise<{ granted: boolean; userToRemove?: IUser }>;

	checkUsernamesMatchAttributes(usernames: string[], attributes: IAbacAttributeDefinition[], object: Pick<IRoom, '_id'>): Promise<void>;

	assertCreatorMayAssign(attributes: IAbacAttributeDefinition[], actor: AbacActor): Promise<{ creatorAdmitted: boolean }>;

	findUnassignableValues?(
		attributes: IAbacAttributeDefinition[],
		actor: AbacActor,
		alreadyAssigned?: IAbacAttributeDefinition[],
	): Promise<IAbacAttributeDefinition[]>;

	filterAssignableAttributes?(
		definitions: IAbacAttributeDefinition[],
		actor: AbacActor,
		alreadyAssigned?: IAbacAttributeDefinition[],
	): Promise<IAbacAttributeDefinition[]>;

	evaluateSubjectsAgainstAttributes(
		subjects: EvaluableSubject[],
		attributes: IAbacAttributeDefinition[],
		object: Pick<IRoom, '_id'>,
	): Promise<Evaluation>;

	evaluateSubjectAgainstRooms(subject: EvaluableSubject, rooms: AtLeast<IRoom, '_id' | 'abacAttributes'>[]): Promise<Evaluation>;

	onRoomAttributesChanged(
		room: AtLeast<IRoom, '_id' | 't' | 'teamMain' | 'abacAttributes'>,
		newAttributes: IAbacAttributeDefinition[],
	): Promise<IUser[]>;

	needsEvaluation(change: AttributeSetChange): boolean;

	previewRoomMembers(
		room: AtLeast<IRoom, '_id' | 'abacAttributes'>,
		attributes: IAbacAttributeDefinition[],
		page: AbacRoomMembershipPreviewPage,
	): Promise<RoomMembersPreview>;

	onSubjectAttributesChanged(user: IUser, next: IAbacAttributeDefinition[]): Promise<Pick<IRoom, '_id' | 'name'>[]>;

	evaluateUserRooms(
		entries: Array<{
			user: Pick<IUser, '_id' | 'emails' | 'username'>;
			rooms: AtLeast<IRoom, '_id' | 'abacAttributes'>[];
		}>,
	): Promise<NonCompliantPair[]>;

	reevaluateUsers(users: ReevaluationUser[]): Promise<void | NonCompliantPair[]>;

	refreshSubjectAttributes(userIds: string[]): Promise<void>;

	/** Security labels: implemented by the local PDP only; a PDP without them makes labels unavailable. */
	decideLabelAccess?(subjects: EvaluableSubject[], label: ISecurityLabel): LabelAccessDecision;

	readerAccessOf?(subject: Pick<IUser, 'abacAttributes'>): ISecurityReaderAccess | undefined;

	clearanceOf?(attributes: IAbacAttributeDefinition[] | undefined): ISecurityClearance | undefined;

	validateSecurityLabel?(label: ISecurityLabel): LabelCheck;

	labelAllowedInRoom?(label: ISecurityLabel, room: Pick<IRoom, 'abacAttributes'>): LabelCheck;

	labelAllowedForPeer?(label: ISecurityLabel, peerAttributes: IAbacAttributeDefinition[] | undefined): LabelCheck;

	securityLabelOptions?(
		room: Pick<IRoom, 'abacAttributes'>,
		sender: Pick<EvaluableSubject, 'abacAttributes'> | undefined,
		lang?: string,
		peer?: { abacAttributes?: IAbacAttributeDefinition[] },
	): SecurityLabelOptions | undefined;

	describeSecurityLabel?(label: ISecurityLabel, lang?: string): SecurityLabelDescription | undefined;
}

export interface IVirtruPDPConfig {
	baseUrl: string;
	clientId: string;
	clientSecret: string;
	oidcEndpoint: string;
	defaultEntityKey: 'emailAddress' | 'oidcIdentifier';
	attributeNamespace: string;
}

export interface ITokenCache {
	accessToken: string;
	expiresAt: number;
}

export interface IGetEntitlementsRequest {
	entityIdentifier: {
		entityChain: {
			entities: IEntityIdentifier[];
		};
	};
	withComprehensiveHierarchy: boolean;
}

export interface IEntityEntitlements {
	ephemeralId?: string;
	actionsPerAttributeValueFqn: Record<string, unknown>;
}

export interface IGetEntitlementsResponse {
	entitlements?: IEntityEntitlements[];
}
