import type { IRocketChatRecord } from './IRocketChatRecord';
import type { IUser } from './IUser';
import type {
	IServerEventAbacActionPerformed,
	IServerEventAbacAttributeChanged,
	IServerEventAbacAttributeStoreSwitched,
	IServerEventAbacMembershipEvaluated,
	IServerEventAbacSecurityPolicyChanged,
	IServerEventAbacObjectAttributeChanged,
	IServerEventAbacObjectAttributesRemoved,
	IServerEventAbacObjectSecurityLabelsChanged,
	IServerEventAbacXmppPeerClearanceChanged,
	IServerEventAbacXmppMessageRefused,
	IServerEventAbacSubjectAttributeChanged,
} from './ServerAudit/IAuditServerAbacAction';
import type { IServerEventSettingsChanged } from './ServerAudit/IAuditServerSettingEvent';
import type {
	IServerEventXmppLinkClosed,
	IServerEventXmppLinkEstablished,
	IServerEventXmppPeerRejected,
	IServerEventXmppRoomJoinRefused,
	IServerEventXmppRoomMembershipApproved,
	IServerEventXmppRoomMembershipDenied,
	IServerEventXmppRoomMembershipRequested,
	IServerEventXmppRoomModeratorGranted,
	IServerEventXmppRoomTemporaryDeleted,
} from './ServerAudit/IAuditServerXmppEvent';
import type { IServerEventUserChanged } from './ServerAudit/IAuditUserChangedEvent';

export enum ServerEventType {
	FAILED_LOGIN_ATTEMPT = 'failed-login-attempt',
	LOGIN = 'login',
}

export interface IServerEvent extends IRocketChatRecord {
	t: ServerEventType | keyof IServerEvents;
	ts: Date;

	// @deprecated
	ip: string;
	// @deprecated
	u?: Partial<Pick<IUser, '_id' | 'username'>>;

	actor?: IAuditServerActor;

	data?: AuditServerEventPayloadItem[];
}

export interface IAuditServerUserActor {
	type: 'user';
	_id: string;
	username: string;
	ip: string;
	useragent: string;
}

export interface IAuditServerSystemActor {
	type: 'system';
	reason?: string;
}

export interface IAuditServerAppActor {
	type: 'app';
	_id: string;
	reason?: string;
}

export type IAuditServerActor = IAuditServerUserActor | IAuditServerSystemActor | IAuditServerAppActor;

interface IAuditServerEvent {
	_id: string;
	t: string;
	ts: Date;
	actor: IAuditServerActor;
}

type AuditServerEventPayloadItem = {
	key: string;
	value: unknown;
};

export interface IAuditServerEventType<E extends AuditServerEventPayloadItem> extends IAuditServerEvent {
	data: E[];
}

export interface IServerEvents {
	'abac.subject.attribute.changed': IServerEventAbacSubjectAttributeChanged;
	'abac.object.attribute.changed': IServerEventAbacObjectAttributeChanged;
	'abac.attribute.changed': IServerEventAbacAttributeChanged;
	'abac.action.performed': IServerEventAbacActionPerformed;
	'abac.object.attributes.removed': IServerEventAbacObjectAttributesRemoved;
	'abac.attribute.store.switched': IServerEventAbacAttributeStoreSwitched;
	'abac.membership.evaluated': IServerEventAbacMembershipEvaluated;
	'abac.security.policy.changed': IServerEventAbacSecurityPolicyChanged;
	'abac.object.security.labels.changed': IServerEventAbacObjectSecurityLabelsChanged;
	'abac.xmpp.peer.clearance.changed': IServerEventAbacXmppPeerClearanceChanged;
	'abac.xmpp.message.refused': IServerEventAbacXmppMessageRefused;
	'settings.changed': IServerEventSettingsChanged;
	'xmpp.link.established': IServerEventXmppLinkEstablished;
	'xmpp.link.closed': IServerEventXmppLinkClosed;
	'xmpp.peer.rejected': IServerEventXmppPeerRejected;
	'xmpp.room.join.refused': IServerEventXmppRoomJoinRefused;
	'xmpp.room.moderator.granted': IServerEventXmppRoomModeratorGranted;
	'xmpp.room.membership.requested': IServerEventXmppRoomMembershipRequested;
	'xmpp.room.membership.approved': IServerEventXmppRoomMembershipApproved;
	'xmpp.room.membership.denied': IServerEventXmppRoomMembershipDenied;
	'xmpp.room.temporary.deleted': IServerEventXmppRoomTemporaryDeleted;
	'user.changed': IServerEventUserChanged;
}

type KeyValuePair = { key: string; value: any };

type ArrayToObject<T extends readonly KeyValuePair[]> = {
	[K in T[number] as K['key']]: K['value'];
};

export type ExtractDataToParams<T extends IAuditServerEventType<any>> =
	T extends IAuditServerEventType<any> ? ArrayToObject<T['data']> : never;
