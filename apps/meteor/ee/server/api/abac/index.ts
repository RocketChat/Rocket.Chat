import { AbacAttributeStoreExternalError, AbacContractError, AbacErrorCode, getPdpHealthErrorCode } from '@rocket.chat/abac';
import { Abac } from '@rocket.chat/core-services';
import type { AbacRoomAttributesGrant } from '@rocket.chat/core-services';
import type { IServerEvents, IUser } from '@rocket.chat/core-typings';
import { ServerEvents, XmppPeerClearances } from '@rocket.chat/models';
import {
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateNotFoundErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import { convertSubObjectsIntoPaths } from '@rocket.chat/tools';

import {
	GenericSuccessSchema,
	PUTAbacAttributeUpdateBodySchema,
	GETAbacAttributesQuerySchema,
	GETAbacAttributesResponseSchema,
	GETAbacAttributeByIdResponseSchema,
	POSTAbacAttributeDefinitionSchema,
	GETAbacAttributeIsInUseResponseSchema,
	POSTRoomAbacAttributesBodySchema,
	POSTRoomSecurityLabelsBodySchema,
	GETRoomSecurityLabelOptionsQuerySchema,
	GETRoomSecurityLabelMarkingResponseSchema,
	GETRoomSecurityLabelOptionsResponseSchema,
	POSTSecurityLabelDescribeBodySchema,
	POSTSecurityLabelDescribeResponseSchema,
	POSTSingleRoomAbacAttributeBodySchema,
	PUTRoomAbacAttributeValuesBodySchema,
	POSTAbacUsersSyncBodySchema,
	GenericErrorSchema,
	GETAbacRoomsListQueryValidator,
	GETAbacRoomsResponseValidator,
	GETAbacAuditEventsQuerySchema,
	GETAbacAuditEventsResponseSchema,
	GETAbacPdpHealthResponseSchema,
	GETAbacPdpHealthErrorResponseSchema,
	GETAbacAttributeKeysResponseSchema,
	GETAbacAssignableAttributesQuerySchema,
	GETAbacAssignableAttributesResponseSchema,
	POSTAbacMembershipPreviewBodySchema,
	POSTAbacMembershipPreviewResponseSchema,
	POSTAbacSecurityPolicyBodySchema,
	POSTAbacSecurityPolicyCheckResponseSchema,
	POSTAbacSecurityPolicyResponseSchema,
	GETAbacSecurityPolicyResponseSchema,
	GETXmppPeerClearancesQuerySchema,
	GETXmppPeerClearancesResponseSchema,
	PUTXmppPeerClearanceBodySchema,
	PUTXmppPeerClearanceResponseSchema,
} from './schemas';
import { API } from '../../../../server/api';
import type { ExtractRoutesFromAPI } from '../../../../server/api/ApiClass';
import { getPaginationItems } from '../../../../server/api/lib/getPaginationItems';
import { canAccessRoomIdAsync } from '../../../../server/lib/authorization/canAccessRoom';
import { getRoomAbacLockContext } from '../../../../server/lib/authorization/getRoomAbacLockContext';
import { hasAllPermissionAsync, hasPermissionAsync } from '../../../../server/lib/authorization/hasPermission';
import { settings } from '../../../../server/settings';
import { toCreationAttributesDenialError } from '../../lib/abac/creationAttributesDenial';
import { toAbacActor } from '../../lib/abac/toAbacActor';

const assertLocalAttributeStore = async (): Promise<void> => {
	if (await Abac.isExternalAttributeStore()) {
		throw new AbacAttributeStoreExternalError();
	}
};

const assertSecurityPolicyManageable = (): void => {
	if (!settings.get('ABAC_Enabled')) {
		throw new AbacContractError(AbacErrorCode.NotEnabled);
	}
	if (settings.get('ABAC_PDP_Type') !== 'local') {
		throw new AbacContractError(AbacErrorCode.SecurityPolicyRequiresLocalPdp);
	}
};

const assertSecurityLabelsOn = (): void => {
	assertSecurityPolicyManageable();
	if (!settings.get('ABAC_Security_Labels_Enabled')) {
		throw new AbacContractError(AbacErrorCode.SecurityLabelsUnavailable);
	}
};

const getRoomAttributesGrant = async (uid: IUser['_id'], rid: string): Promise<AbacRoomAttributesGrant | undefined> => {
	if (await hasAllPermissionAsync(uid, ['abac-management', 'manage-abac-admin-rooms'])) {
		return 'manage-abac-admin-rooms';
	}

	if (await hasPermissionAsync(uid, 'edit-room-abac-attributes', rid)) {
		return 'edit-room-abac-attributes';
	}

	return undefined;
};

const abacEndpoints = API.v1
	.post(
		'abac/rooms/:rid/attributes',
		{
			authRequired: true,
			body: POSTRoomAbacAttributesBodySchema,
			response: {
				200: GenericSuccessSchema,
				401: validateUnauthorizedErrorResponse,
				400: GenericErrorSchema,
				403: validateForbiddenErrorResponse,
			},
			license: ['abac'],
		},
		async function action() {
			const { rid } = this.urlParams;
			const { attributes } = this.bodyParams;

			const grant = await getRoomAttributesGrant(this.userId, rid);
			if (!grant) {
				return API.v1.forbidden('User does not have the permissions required for this action');
			}

			if (!settings.get('ABAC_Enabled')) {
				throw new Error('error-abac-not-enabled');
			}

			// This is a replace-all operation
			// IF you need fine grained, use the other endpoints for removing, editing & adding single attributes
			await Abac.setRoomAbacAttributes(rid, attributes, toAbacActor(this.user), grant);
			return API.v1.success();
		},
	)
	.delete(
		'abac/rooms/:rid/attributes',
		{
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-rooms'],
			response: {
				200: GenericSuccessSchema,
				401: validateUnauthorizedErrorResponse,
				400: GenericErrorSchema,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { rid } = this.urlParams;

			// We don't need to check if ABAC is enabled to clear attributes
			// Since we're always allowing this operation
			// license check is also not required
			await Abac.setRoomAbacAttributes(rid, {}, toAbacActor(this.user), 'manage-abac-admin-rooms');
			return API.v1.success();
		},
	)
	.post(
		'abac/rooms/:rid/security-labels',
		{
			authRequired: true,
			body: POSTRoomSecurityLabelsBodySchema,
			response: {
				200: GenericSuccessSchema,
				401: validateUnauthorizedErrorResponse,
				400: GenericErrorSchema,
				403: validateForbiddenErrorResponse,
			},
			license: ['abac'],
		},
		async function action() {
			const { rid } = this.urlParams;

			if (!(await getRoomAttributesGrant(this.userId, rid))) {
				return API.v1.forbidden('User does not have the permissions required for this action');
			}

			// Turning a room's labels off stays possible once the workspace turned them off
			if (this.bodyParams.enabled) {
				assertSecurityLabelsOn();
			}
			await Abac.setRoomSecurityLabels(rid, this.bodyParams, toAbacActor(this.user));
			return API.v1.success();
		},
	)
	.get(
		'abac/rooms/:rid/security-labels/options',
		{
			authRequired: true,
			query: GETRoomSecurityLabelOptionsQuerySchema,
			response: {
				200: GETRoomSecurityLabelOptionsResponseSchema,
				401: validateUnauthorizedErrorResponse,
				400: GenericErrorSchema,
				403: validateForbiddenErrorResponse,
			},
			license: ['abac'],
		},
		async function action() {
			const { rid } = this.urlParams;
			const asDefault = this.queryParams.for === 'room';

			const allowed = asDefault ? await getRoomAttributesGrant(this.userId, rid) : await canAccessRoomIdAsync(rid, this.userId);
			if (!allowed) {
				return API.v1.forbidden('User does not have the permissions required for this action');
			}

			assertSecurityLabelsOn();
			const options = await Abac.getSecurityLabelOptions(rid, {
				...(!asDefault && { senderId: this.userId }),
				lang: this.user.language || settings.get<string>('Language'),
			});
			return API.v1.success({ options });
		},
	)
	.get(
		'abac/rooms/:rid/security-labels/marking',
		{
			authRequired: true,
			response: {
				200: GETRoomSecurityLabelMarkingResponseSchema,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
			license: ['abac'],
		},
		async function action() {
			const { rid } = this.urlParams;
			if (!(await canAccessRoomIdAsync(rid, this.userId))) {
				return API.v1.forbidden('User does not have the permissions required for this action');
			}
			const label = await Abac.roomHeaderLabel(rid);
			return API.v1.success(label ? { label } : {});
		},
	)
	.post(
		'abac/security-labels/describe',
		{
			authRequired: true,
			body: POSTSecurityLabelDescribeBodySchema,
			response: {
				200: POSTSecurityLabelDescribeResponseSchema,
				401: validateUnauthorizedErrorResponse,
				400: GenericErrorSchema,
			},
			license: ['abac'],
		},
		async function action() {
			assertSecurityLabelsOn();
			const description = await Abac.describeSecurityLabel(this.bodyParams.label, this.user.language || settings.get<string>('Language'));
			return API.v1.success(description);
		},
	)
	// add an abac attribute by key
	.post(
		'abac/rooms/:rid/attributes/:key',
		{
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-rooms'],
			license: ['abac'],
			body: POSTSingleRoomAbacAttributeBodySchema,
			response: {
				200: GenericSuccessSchema,
				401: validateUnauthorizedErrorResponse,
				400: GenericErrorSchema,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { rid, key } = this.urlParams;
			const { values } = this.bodyParams;

			if (!settings.get('ABAC_Enabled')) {
				throw new Error('error-abac-not-enabled');
			}

			await Abac.addRoomAbacAttributeByKey(rid, key, values, toAbacActor(this.user));
			return API.v1.success();
		},
	)
	// edit a room attribute
	.put(
		'abac/rooms/:rid/attributes/:key',
		{
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-rooms'],
			body: PUTRoomAbacAttributeValuesBodySchema,
			response: {
				200: GenericSuccessSchema,
				401: validateUnauthorizedErrorResponse,
				400: GenericErrorSchema,
				403: validateForbiddenErrorResponse,
			},
			license: ['abac'],
		},
		async function action() {
			const { rid, key } = this.urlParams;
			const { values } = this.bodyParams;

			if (!settings.get('ABAC_Enabled')) {
				throw new Error('error-abac-not-enabled');
			}

			await Abac.replaceRoomAbacAttributeByKey(rid, key, values, toAbacActor(this.user));
			return API.v1.success();
		},
	)
	// delete a room attribute
	.delete(
		'abac/rooms/:rid/attributes/:key',
		{
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-rooms'],
			response: {
				200: GenericSuccessSchema,
				401: validateUnauthorizedErrorResponse,
				400: GenericErrorSchema,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { rid, key } = this.urlParams;

			await Abac.removeRoomAbacAttribute(rid, key, toAbacActor(this.user));
			return API.v1.success();
		},
	)
	// attribute endpoints
	// list attributes
	.get(
		'abac/attributes',
		{
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-room-attributes'],
			query: GETAbacAttributesQuerySchema,
			response: {
				200: GETAbacAttributesResponseSchema,
				401: validateUnauthorizedErrorResponse,
				400: GenericErrorSchema,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { key, values } = this.queryParams;

			return API.v1.success(
				await Abac.listAbacAttributes(
					{
						key,
						values,
						offset,
						count,
					},
					toAbacActor(this.user),
				),
			);
		},
	)

	.post(
		'abac/users/sync',
		{
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-room-attributes'],
			license: ['abac'],
			body: POSTAbacUsersSyncBodySchema,
			response: {
				200: GenericSuccessSchema,
				401: validateUnauthorizedErrorResponse,
				400: GenericErrorSchema,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			if (!settings.get('ABAC_Enabled')) {
				throw new Error('error-abac-not-enabled');
			}

			const { usernames, ids, emails, ldapIds } = this.bodyParams;

			await Abac.reevaluateUsers({ usernames, ids, emails, ldapIds });

			return API.v1.success();
		},
	)
	.post(
		'abac/attributes',
		{
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-room-attributes'],
			license: ['abac'],
			body: POSTAbacAttributeDefinitionSchema,
			response: {
				200: GenericSuccessSchema,
				401: validateUnauthorizedErrorResponse,
				400: GenericErrorSchema,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			if (!settings.get('ABAC_Enabled')) {
				throw new Error('error-abac-not-enabled');
			}

			await assertLocalAttributeStore();

			await Abac.addAbacAttribute(this.bodyParams, toAbacActor(this.user));
			return API.v1.success();
		},
	)
	// update attribute definition (key and/or values)
	.put(
		'abac/attributes/:_id',
		{
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-room-attributes'],
			license: ['abac'],
			body: PUTAbacAttributeUpdateBodySchema,
			response: {
				200: GenericSuccessSchema,
				401: validateUnauthorizedErrorResponse,
				400: GenericErrorSchema,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { _id } = this.urlParams;
			if (!settings.get('ABAC_Enabled')) {
				throw new Error('error-abac-not-enabled');
			}

			await assertLocalAttributeStore();

			await Abac.updateAbacAttributeById(_id, this.bodyParams, toAbacActor(this.user));
			return API.v1.success();
		},
	)
	// get single attribute with usage
	.get(
		'abac/attributes/:_id',
		{
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-room-attributes'],
			response: {
				200: GETAbacAttributeByIdResponseSchema,
				401: validateUnauthorizedErrorResponse,
				400: GenericErrorSchema,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { _id } = this.urlParams;

			await assertLocalAttributeStore();

			const result = await Abac.getAbacAttributeById(_id, toAbacActor(this.user));
			return API.v1.success(result);
		},
	)
	// delete attribute (only if not in use)
	.delete(
		'abac/attributes/:_id',
		{
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-room-attributes'],
			response: {
				200: GenericSuccessSchema,
				401: validateUnauthorizedErrorResponse,
				400: GenericErrorSchema,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { _id } = this.urlParams;

			await assertLocalAttributeStore();

			await Abac.deleteAbacAttributeById(_id, toAbacActor(this.user));
			return API.v1.success();
		},
	)
	// check if attribute is in use
	.get(
		'abac/attributes/:key/is-in-use',
		{
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-room-attributes'],
			response: {
				200: GETAbacAttributeIsInUseResponseSchema,
				401: validateUnauthorizedErrorResponse,
				400: GenericErrorSchema,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { key } = this.urlParams;

			await assertLocalAttributeStore();

			const inUse = await Abac.isAbacAttributeInUseByKey(key);
			return API.v1.success({ inUse });
		},
	)
	.get(
		'abac/rooms',
		{
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-rooms'],
			response: {
				200: GETAbacRoomsResponseValidator,
				401: validateUnauthorizedErrorResponse,
				400: GenericErrorSchema,
				403: validateForbiddenErrorResponse,
			},
			query: GETAbacRoomsListQueryValidator,
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { filter, filterType } = this.queryParams;

			const result = await Abac.listAbacRooms(
				{
					offset,
					count,
					filter,
					filterType,
				},
				toAbacActor(this.user),
			);

			return API.v1.success(result);
		},
	)
	.get(
		'abac/pdp/health',
		{
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-settings'],
			rateLimiterOptions: {
				numRequestsAllowed: 5,
				intervalTimeInMS: 60000,
			},
			response: {
				200: GETAbacPdpHealthResponseSchema,
				400: GETAbacPdpHealthErrorResponseSchema,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			try {
				await Abac.getPDPHealth();
				return API.v1.success({ available: true, message: 'ABAC_PDP_Health_OK' });
			} catch (err) {
				return API.v1.failure({ available: false, message: getPdpHealthErrorCode(err) });
			}
		},
	)
	.get(
		'abac/audit',
		{
			response: {
				200: GETAbacAuditEventsResponseSchema,
				400: GenericErrorSchema,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
			query: GETAbacAuditEventsQuerySchema,
			authRequired: true,
			permissionsRequired: ['abac-management', 'view-abac-admin-audit'],
			license: ['abac', 'auditing'],
		},
		async function action() {
			const { start, end, actor } = this.queryParams;

			const { offset, count } = await getPaginationItems(this.queryParams);
			const { sort } = await this.parseJsonQuery();
			const _sort = { ts: sort?.ts ? sort?.ts : -1 };

			const { cursor, totalCount } = ServerEvents.findPaginated(
				{
					...(actor && convertSubObjectsIntoPaths({ actor })),
					ts: {
						$gte: start ? new Date(start) : new Date(0),
						$lte: end ? new Date(end) : new Date(),
					},
					t: {
						$in: [
							'abac.attribute.changed',
							'abac.object.attribute.changed',
							'abac.object.attributes.removed',
							'abac.action.performed',
							'abac.attribute.store.switched',
							'abac.membership.evaluated',
							'abac.security.policy.changed',
							'abac.object.security.labels.changed',
							'abac.xmpp.peer.clearance.changed',
							'abac.xmpp.message.refused',
						],
					},
				},
				{
					sort: _sort,
					skip: offset,
					limit: count,
					allowDiskUse: true,
				},
			);

			const [events, total] = await Promise.all([cursor.toArray(), totalCount]);

			return API.v1.success({
				events: events as (
					| IServerEvents['abac.action.performed']
					| IServerEvents['abac.attribute.changed']
					| IServerEvents['abac.object.attribute.changed']
					| IServerEvents['abac.object.attributes.removed']
					| IServerEvents['abac.attribute.store.switched']
					| IServerEvents['abac.membership.evaluated']
					| IServerEvents['abac.security.policy.changed']
					| IServerEvents['abac.object.security.labels.changed']
					| IServerEvents['abac.xmpp.peer.clearance.changed']
					| IServerEvents['abac.xmpp.message.refused']
				)[],
				count: events.length,
				offset,
				total,
			});
		},
	)

	.get(
		'abac/attributes.listKeys',
		{
			authRequired: true,
			permissionsRequired: ['manage-abac-admin-settings'],
			license: ['abac'],
			response: {
				200: GETAbacAttributeKeysResponseSchema,
				400: GenericErrorSchema,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const keys = (await Abac.listAbacAttributeKeys(toAbacActor(this.user))).sort((a, b) => a.localeCompare(b));

			return API.v1.success({ data: keys.map((key) => ({ key, label: key })) });
		},
	)
	.get(
		'abac/attributes.listAssignable',
		{
			authRequired: true,
			license: ['abac'],
			query: GETAbacAssignableAttributesQuerySchema,
			response: {
				200: GETAbacAssignableAttributesResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			if (!settings.get('ABAC_Enabled')) {
				throw new AbacContractError(AbacErrorCode.NotEnabled);
			}

			const { rid } = this.queryParams;
			const { enforcementOn, requiredAttributeKeys } = getRoomAbacLockContext();
			const requiredKeys = enforcementOn ? requiredAttributeKeys : [];
			const securityPolicy = await Abac.getActiveSecurityPolicy();
			const policy = securityPolicy
				? { name: securityPolicy.name, ...(securityPolicy.version && { version: securityPolicy.version }) }
				: undefined;

			if (rid) {
				const grant = await getRoomAttributesGrant(this.userId, rid);
				if (!grant) {
					return API.v1.forbidden('User does not have the permissions required for this action');
				}

				return API.v1.success({
					attributes: await Abac.listRoomAssignableAttributes(rid, toAbacActor(this.user), grant),
					requiredKeys,
					...(policy && { policy }),
				});
			}

			if (!(await hasPermissionAsync(this.userId, 'create-abac-managed-room'))) {
				return API.v1.forbidden('User does not have the permissions required for this action');
			}

			return API.v1.success({
				attributes: await Abac.listAssignableAttributes(toAbacActor(this.user)),
				requiredKeys,
				...(policy && { policy }),
			});
		},
	)
	.post(
		'abac/rooms.evaluateMembership',
		{
			authRequired: true,
			license: ['abac'],
			rateLimiterOptions: {
				numRequestsAllowed: 20,
				intervalTimeInMS: 10000,
				bypassPermissions: ['abac-management', 'manage-abac-admin-rooms'],
			},
			body: POSTAbacMembershipPreviewBodySchema,
			response: {
				200: POSTAbacMembershipPreviewResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			if (!settings.get('ABAC_Enabled')) {
				throw new AbacContractError(AbacErrorCode.NotEnabled);
			}

			if ('rid' in this.bodyParams) {
				const { rid, attributes, filter, after, group } = this.bodyParams;
				const grant = await getRoomAttributesGrant(this.userId, rid);
				if (!grant) {
					return API.v1.forbidden('User does not have the permissions required for this action');
				}

				return API.v1.success(await Abac.previewRoomMembers(rid, attributes, toAbacActor(this.user), { filter, after, group }, grant));
			}

			if (!(await hasPermissionAsync(this.userId, 'create-abac-managed-room'))) {
				return API.v1.forbidden('User does not have the permissions required for this action');
			}

			const { members, attributes, excludeSelf = false } = this.bodyParams;
			const named = members.filter((username) => username !== this.user.username).length;
			if (named + (excludeSelf ? 0 : 1) > settings.get<number>('API_User_Limit')) {
				throw new AbacContractError(AbacErrorCode.PreviewTooManyMembers);
			}

			const result = await Abac.previewCreationMembers(members, attributes, toAbacActor(this.user), { creatorJoins: !excludeSelf });
			if (!result.allowed) {
				throw toCreationAttributesDenialError(result);
			}

			return API.v1.success(result.preview);
		},
	)
	.post(
		'abac/security-policy.check',
		{
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-settings'],
			license: ['abac'],
			body: POSTAbacSecurityPolicyBodySchema,
			response: {
				200: POSTAbacSecurityPolicyCheckResponseSchema,
				400: GenericErrorSchema,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			assertSecurityPolicyManageable();
			return API.v1.success(await Abac.checkSecurityPolicy(this.bodyParams.xml));
		},
	)
	.post(
		'abac/security-policy',
		{
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-settings'],
			license: ['abac'],
			body: POSTAbacSecurityPolicyBodySchema,
			response: {
				200: POSTAbacSecurityPolicyResponseSchema,
				400: GenericErrorSchema,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			assertSecurityPolicyManageable();
			const { xml, fileName } = this.bodyParams;
			return API.v1.success(await Abac.activateSecurityPolicy(xml, toAbacActor(this.user), { fileName }));
		},
	)
	.get(
		'abac/security-policy',
		{
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-settings'],
			license: ['abac'],
			response: {
				200: GETAbacSecurityPolicyResponseSchema,
				400: GenericErrorSchema,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			return API.v1.success({ policy: await Abac.getActiveSecurityPolicy() });
		},
	)
	.delete(
		'abac/security-policy',
		{
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-settings'],
			license: ['abac'],
			response: {
				200: GenericSuccessSchema,
				400: GenericErrorSchema,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			await Abac.deactivateSecurityPolicy(toAbacActor(this.user));
			return API.v1.success();
		},
	)
	.get(
		'abac/xmpp/peers',
		{
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-settings'],
			license: ['abac'],
			query: GETXmppPeerClearancesQuerySchema,
			response: {
				200: GETXmppPeerClearancesResponseSchema,
				400: GenericErrorSchema,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { cursor, totalCount } = XmppPeerClearances.findPaginatedByDomainText(this.queryParams.filter, {
				sort: { _id: 1 },
				skip: offset,
				limit: count,
			});
			const [peers, total] = await Promise.all([cursor.toArray(), totalCount]);

			return API.v1.success({ peers, count: peers.length, offset, total });
		},
	)
	.get(
		'abac/xmpp/peers/:domain/clearance',
		{
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-settings'],
			license: ['abac'],
			response: {
				200: PUTXmppPeerClearanceResponseSchema,
				400: GenericErrorSchema,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
				404: validateNotFoundErrorResponse,
			},
		},
		async function action() {
			const peer = await XmppPeerClearances.findOneByDomain(this.urlParams.domain);
			if (!peer) {
				return API.v1.notFound();
			}
			return API.v1.success({ peer });
		},
	)
	.put(
		'abac/xmpp/peers/:domain/clearance',
		{
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-settings'],
			license: ['abac'],
			body: PUTXmppPeerClearanceBodySchema,
			response: {
				200: PUTXmppPeerClearanceResponseSchema,
				400: GenericErrorSchema,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			assertSecurityPolicyManageable();
			const peer = await Abac.setXmppPeerClearance(this.urlParams.domain, this.bodyParams.attributes, toAbacActor(this.user));
			return API.v1.success({ peer });
		},
	)
	.delete(
		'abac/xmpp/peers/:domain/clearance',
		{
			authRequired: true,
			permissionsRequired: ['abac-management', 'manage-abac-admin-settings'],
			license: ['abac'],
			response: {
				200: GenericSuccessSchema,
				400: GenericErrorSchema,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			await Abac.removeXmppPeerClearance(this.urlParams.domain, toAbacActor(this.user));
			return API.v1.success();
		},
	);

export type AbacEndpoints = ExtractRoutesFromAPI<typeof abacEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends AbacEndpoints {}
}
