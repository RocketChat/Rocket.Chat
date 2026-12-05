import type {
	IUser,
	IRoom,
	IAuditServerEventType,
	IAbacAttributeDefinition,
	IRoomSecurityLabels,
	IServerEvents,
	Optional,
	XmppMessageRefusalReason,
} from '..';

export type MinimalUser = Pick<IUser, 'username'> & Optional<Pick<IUser, '_id'>, '_id'>;
export type MinimalRoom = Pick<IRoom, '_id' | 'name'>;
export type MinimalApp = { _id: string; name?: string };

export type AbacAuditReason =
	| 'ldap-sync'
	| 'room-attributes-change'
	| 'system'
	| 'api'
	| 'realtime-policy-eval'
	| 'virtru-pdp-sync'
	| 'attribute-store-switch'
	| 'store-validation-bypassed'
	| 'security-policy'
	| 'room-security-labels-change'
	| 'xmpp-peer-clearance-change'
	| 'xmpp-message-refused';

export type AbacPdpType = 'local' | 'virtru';

/** `spif` is never a setting value: it is the store in effect while a security policy is active under the local PDP. */
export type AbacAttributeStoreType = 'local' | 'virtru' | 'spif';

export type AbacActionPerformed = 'revoked-object-access' | 'granted-object-access';

export type AbacAttributeDefinitionChangeType =
	| 'created'
	| 'updated'
	| 'deleted'
	| 'all-deleted'
	| 'key-removed'
	| 'key-renamed'
	| 'value-removed'
	| 'key-added'
	| 'key-updated';

// Since user attributes can grow without limits, we're only logging the diffs
export interface IServerEventAbacSubjectAttributeChanged extends IAuditServerEventType<
	{ key: 'subject'; value: MinimalUser } | { key: 'reason'; value: AbacAuditReason } | { key: 'diff'; value: IAbacAttributeDefinition[] }
> {
	t: 'abac.subject.attribute.changed';
}

export interface IServerEventAbacObjectAttributeChanged extends IAuditServerEventType<
	| { key: 'room'; value: MinimalRoom }
	| { key: 'reason'; value: AbacAuditReason }
	| { key: 'previous'; value: IAbacAttributeDefinition[] }
	| { key: 'current'; value: IAbacAttributeDefinition[] | null }
	| { key: 'change'; value: AbacAttributeDefinitionChangeType }
	| { key: 'app'; value: MinimalApp | null }
> {
	t: 'abac.object.attribute.changed';
}

export interface IServerEventAbacAttributeChanged extends IAuditServerEventType<
	| { key: 'attributeKey'; value: string }
	| { key: 'reason'; value: AbacAuditReason }
	| { key: 'change'; value: AbacAttributeDefinitionChangeType }
	| { key: 'current'; value: IAbacAttributeDefinition | null | undefined }
	| { key: 'diff'; value: IAbacAttributeDefinition | undefined }
> {
	t: 'abac.attribute.changed';
}

export interface IServerEventAbacActionPerformed extends IAuditServerEventType<
	| { key: 'action'; value: AbacActionPerformed }
	| { key: 'reason'; value: AbacAuditReason }
	| { key: 'subject'; value: MinimalUser | undefined }
	| { key: 'object'; value: MinimalRoom | undefined }
	| { key: 'pdp'; value: AbacPdpType | undefined }
> {
	t: 'abac.action.performed';
}

export interface IServerEventAbacObjectAttributesRemoved extends IAuditServerEventType<
	| { key: 'room'; value: MinimalRoom }
	| { key: 'reason'; value: AbacAuditReason }
	| { key: 'previous'; value: IAbacAttributeDefinition[] }
	| { key: 'current'; value: IAbacAttributeDefinition[] | null }
	| { key: 'change'; value: AbacAttributeDefinitionChangeType }
> {
	t: 'abac.object.attributes.removed';
}

export interface IServerEventAbacAttributeStoreSwitched extends IAuditServerEventType<
	| { key: 'from'; value: AbacAttributeStoreType }
	| { key: 'to'; value: AbacAttributeStoreType }
	| { key: 'reason'; value: AbacAuditReason }
	| { key: 'roomsAffected'; value: number }
> {
	t: 'abac.attribute.store.switched';
}

export interface IServerEventAbacMembershipEvaluated extends IAuditServerEventType<
	| { key: 'reason'; value: AbacAuditReason }
	| { key: 'attributes'; value: IAbacAttributeDefinition[] }
	| { key: 'subjects'; value: MinimalUser[] }
> {
	t: 'abac.membership.evaluated';
}

export type AbacSecurityPolicyChange = 'activated' | 'replaced' | 'deactivated';

export interface IServerEventAbacSecurityPolicyChanged extends IAuditServerEventType<
	| { key: 'change'; value: AbacSecurityPolicyChange }
	| { key: 'reason'; value: AbacAuditReason }
	| { key: 'policy'; value: { policyId: string; name: string; version?: string } | null }
	| { key: 'previous'; value: { policyId: string; name: string; version?: string } | null }
	| { key: 'removedValues'; value: IAbacAttributeDefinition[] }
> {
	t: 'abac.security.policy.changed';
}

export type AbacRoomSecurityLabelsChange = 'enabled' | 'disabled' | 'default-changed';

export interface IServerEventAbacObjectSecurityLabelsChanged extends IAuditServerEventType<
	| { key: 'room'; value: MinimalRoom }
	| { key: 'change'; value: AbacRoomSecurityLabelsChange }
	| { key: 'reason'; value: AbacAuditReason }
	| { key: 'previous'; value: IRoomSecurityLabels | null }
	| { key: 'current'; value: IRoomSecurityLabels }
> {
	t: 'abac.object.security.labels.changed';
}

export type AbacXmppPeerClearanceChange = 'set' | 'removed';

export interface IServerEventAbacXmppPeerClearanceChanged extends IAuditServerEventType<
	| { key: 'domain'; value: string }
	| { key: 'change'; value: AbacXmppPeerClearanceChange }
	| { key: 'reason'; value: AbacAuditReason }
	| { key: 'previous'; value: IAbacAttributeDefinition[] | null }
	| { key: 'current'; value: IAbacAttributeDefinition[] | null }
> {
	t: 'abac.xmpp.peer.clearance.changed';
}

export interface IServerEventAbacXmppMessageRefused extends IAuditServerEventType<
	| { key: 'domain'; value: string }
	| { key: 'room'; value: MinimalRoom | null }
	| { key: 'refusal'; value: XmppMessageRefusalReason }
	| { key: 'reason'; value: AbacAuditReason }
> {
	t: 'abac.xmpp.message.refused';
}

// Utility type to extract all ABAC-related server event names
// (ensures that only events prefixed with "abac." are included)
export type AbacAuditServerEventKey = Extract<keyof IServerEvents, `abac.${string}`>;
