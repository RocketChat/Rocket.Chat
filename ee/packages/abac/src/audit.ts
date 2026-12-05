import type { AbacActor } from '@rocket.chat/core-services';
import type {
	ExtractDataToParams,
	IAbacAttributeDefinition,
	IAuditServerActor,
	IServerEvents,
	AbacAuditServerEventKey,
	AbacAttributeDefinitionChangeType,
	AbacAuditReason,
	AbacAttributeStoreType,
	AbacPdpType,
	MinimalApp,
	MinimalRoom,
	MinimalUser,
	AbacActionPerformed,
	AbacSecurityPolicyChange,
	AbacRoomSecurityLabelsChange,
	AbacXmppPeerClearanceChange,
	XmppMessageRefusalReason,
	IRoomSecurityLabels,
} from '@rocket.chat/core-typings';
import { ServerEvents } from '@rocket.chat/models';

import { logger } from './logger';

type EventParamsMap = {
	[K in AbacAuditServerEventKey]: ExtractDataToParams<IServerEvents[K]>;
};

type EventPayload<K extends AbacAuditServerEventKey> = EventParamsMap[K];

export type AbacAuditEventName = AbacAuditServerEventKey;

export type AbacAuditEventPayload<K extends AbacAuditEventName = AbacAuditEventName> = EventPayload<K>;

async function audit<K extends AbacAuditServerEventKey>(event: K, payload: EventPayload<K>, actor: IAuditServerActor): Promise<void> {
	return ServerEvents.createAuditServerEvent(event, payload, actor).catch((err) =>
		logger.error({ msg: 'Failed to write ABAC audit event', event, err }),
	);
}

export const Audit = {
	attributeCreated: async (attribute: IAbacAttributeDefinition, actor: AbacActor) => {
		return audit(
			'abac.attribute.changed',
			{
				attributeKey: attribute.key,
				reason: 'api',
				change: 'created',
				current: attribute,
			} as EventPayload<'abac.attribute.changed'>,
			{ type: 'user', _id: actor._id, username: actor.username, ip: '0.0.0.0', useragent: '' },
		);
	},
	attributeUpdated: async (current: IAbacAttributeDefinition, diff: IAbacAttributeDefinition, actor: AbacActor) => {
		return audit(
			'abac.attribute.changed',
			{
				attributeKey: current.key,
				reason: 'api',
				change: 'updated',
				current,
				diff,
			},
			{ type: 'user', _id: actor._id, username: actor.username, ip: '0.0.0.0', useragent: '' },
		);
	},
	attributeDeleted: async (attribute: IAbacAttributeDefinition, actor: AbacActor) => {
		return audit(
			'abac.attribute.changed',
			{
				attributeKey: attribute.key,
				reason: 'api',
				change: 'deleted',
				current: null,
				diff: attribute,
			},
			{ type: 'user', _id: actor._id, username: actor.username, ip: '0.0.0.0', useragent: '' },
		);
	},
	objectAttributeChanged: async (
		minimalRoom: MinimalRoom,
		previous: IAbacAttributeDefinition[],
		current: IAbacAttributeDefinition[],
		change: AbacAttributeDefinitionChangeType,
		actor: AbacActor,
		reason: AbacAuditReason = 'api',
		app?: MinimalApp,
	) => {
		return audit(
			'abac.object.attribute.changed',
			{
				room: minimalRoom,
				reason,
				change,
				previous,
				current,
				app: app ?? null,
			},
			{ type: 'user', _id: actor._id, username: actor.username, ip: '0.0.0.0', useragent: '' },
		);
	},
	objectAttributeRemoved: async (
		minimalRoom: MinimalRoom,
		previous: IAbacAttributeDefinition[],
		current: IAbacAttributeDefinition[],
		change: AbacAttributeDefinitionChangeType,
		actor: AbacActor,
	) => {
		return audit(
			'abac.object.attribute.changed',
			{
				room: minimalRoom,
				reason: 'api',
				change,
				previous,
				current,
				app: null,
			},
			{ type: 'user', _id: actor._id, username: actor.username, ip: '0.0.0.0', useragent: '' },
		);
	},
	objectAttributesRemoved: async (minimalRoom: MinimalRoom, previous: IAbacAttributeDefinition[], actor: AbacActor) => {
		return audit(
			'abac.object.attributes.removed',
			{
				room: minimalRoom,
				reason: 'api',
				change: 'all-deleted',
				previous,
				current: null,
			},
			{ type: 'user', _id: actor._id, username: actor.username, ip: '0.0.0.0', useragent: '' },
		);
	},
	actionPerformed: async (
		subject: MinimalUser,
		object: MinimalRoom,
		reason: AbacAuditReason = 'room-attributes-change',
		actionPerformed: AbacActionPerformed = 'revoked-object-access',
		pdp?: AbacPdpType,
	) => {
		return audit(
			'abac.action.performed',
			{
				action: actionPerformed,
				reason,
				subject,
				object,
				pdp,
			},
			{ type: 'system' },
		);
	},
	objectAccessGranted: async (entries: Array<{ subject: MinimalUser; object: MinimalRoom }>) => {
		if (!entries.length) {
			return;
		}

		return ServerEvents.createAuditServerEvents(
			entries.map(({ subject, object }) => ({
				key: 'abac.action.performed' as const,
				data: { action: 'granted-object-access' as const, reason: 'system' as const, subject, object, pdp: undefined },
				actor: { type: 'system' as const },
			})),
		).catch((err) =>
			logger.error({ msg: 'Failed to write ABAC audit events', event: 'abac.action.performed', count: entries.length, err }),
		);
	},
	subjectAttributeChanged: async (diff: IAbacAttributeDefinition[], subject: MinimalUser) => {
		return audit(
			'abac.subject.attribute.changed',
			{
				subject,
				reason: 'ldap-sync',
				diff,
			},
			{ type: 'system' },
		);
	},
	attributeStoreSwitched: async (from: AbacAttributeStoreType, to: AbacAttributeStoreType, roomsAffected: number) => {
		return audit('abac.attribute.store.switched', { from, to, reason: 'attribute-store-switch', roomsAffected }, { type: 'system' });
	},
	securityPolicyChanged: async (
		change: AbacSecurityPolicyChange,
		policy: { policyId: string; name: string; version?: string } | null,
		previous: { policyId: string; name: string; version?: string } | null,
		removedValues: IAbacAttributeDefinition[],
		actor: AbacActor,
	) => {
		return audit(
			'abac.security.policy.changed',
			{ change, reason: 'security-policy', policy, previous, removedValues },
			{ type: 'user', _id: actor._id, username: actor.username, ip: '0.0.0.0', useragent: '' },
		);
	},
	roomSecurityLabelsChanged: async (
		room: MinimalRoom,
		change: AbacRoomSecurityLabelsChange,
		previous: IRoomSecurityLabels | null,
		current: IRoomSecurityLabels,
		actor: AbacActor,
	) => {
		return audit(
			'abac.object.security.labels.changed',
			{ room, change, reason: 'room-security-labels-change', previous, current },
			{ type: 'user', _id: actor._id, username: actor.username, ip: '0.0.0.0', useragent: '' },
		);
	},
	xmppMessageRefused: async (domain: string, room: MinimalRoom | null, refusal: XmppMessageRefusalReason) => {
		return audit('abac.xmpp.message.refused', { domain, room, refusal, reason: 'xmpp-message-refused' }, { type: 'system' });
	},
	xmppPeerClearanceChanged: async (
		domain: string,
		change: AbacXmppPeerClearanceChange,
		previous: IAbacAttributeDefinition[] | null,
		current: IAbacAttributeDefinition[] | null,
		actor: AbacActor,
	) => {
		return audit(
			'abac.xmpp.peer.clearance.changed',
			{ domain, change, reason: 'xmpp-peer-clearance-change', previous, current },
			{ type: 'user', _id: actor._id, username: actor.username, ip: '0.0.0.0', useragent: '' },
		);
	},
	membershipEvaluated: async (attributes: IAbacAttributeDefinition[], subjects: MinimalUser[], actor: AbacActor) => {
		return audit(
			'abac.membership.evaluated',
			{ reason: 'api', attributes, subjects },
			{ type: 'user', _id: actor._id, username: actor.username, ip: '0.0.0.0', useragent: '' },
		);
	},
};
