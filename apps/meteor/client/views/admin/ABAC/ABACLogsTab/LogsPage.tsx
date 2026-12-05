import type {
	AbacAttributeDefinitionChangeType,
	AbacActionPerformed,
	AbacSecurityPolicyChange,
	AbacRoomSecurityLabelsChange,
	AbacXmppPeerClearanceChange,
	Serialized,
} from '@rocket.chat/core-typings';
import { Box, InputBox, Pagination } from '@rocket.chat/fuselage';
import type { OperationResult } from '@rocket.chat/rest-typings';
import { UserAvatar } from '@rocket.chat/ui-avatar';
import {
	GenericTable,
	GenericTableBody,
	GenericTableCell,
	GenericTableHeader,
	GenericTableHeaderCell,
	GenericTableRow,
	usePaginatedQuery,
	usePagination,
	GenericNoResults,
	useFormatDateAndTime,
} from '@rocket.chat/ui-client';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import type { TFunction } from 'i18next';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { FilterBar, FilterBarFilters } from '../../../../components/FilterBar';
import { ABACQueryKeys } from '../../../../lib/queryKeys';
import DateRangePicker, { type DateRangePreset } from '../../moderation/helpers/DateRangePicker';

type AbacAuditEvent = Serialized<OperationResult<'GET', '/v1/abac/audit'>>['events'][number];

const getActionLabel = (
	t: TFunction,
	action?:
		| AbacAttributeDefinitionChangeType
		| AbacActionPerformed
		| AbacSecurityPolicyChange
		| AbacRoomSecurityLabelsChange
		| AbacXmppPeerClearanceChange
		| null,
) => {
	switch (action) {
		case 'created':
			return t('Created');
		case 'updated':
			return t('Updated');
		case 'deleted':
			return t('Deleted');
		case 'all-deleted':
			return t('ABAC_All_Attributes_deleted');
		case 'key-removed':
			return t('ABAC_Key_removed');
		case 'key-renamed':
			return t('ABAC_Key_renamed');
		case 'value-removed':
			return t('ABAC_Value_removed');
		case 'key-added':
			return t('ABAC_Key_added');
		case 'key-updated':
			return t('ABAC_Key_updated');
		case 'revoked-object-access':
			return t('ABAC_Revoked_Object_Access');
		case 'granted-object-access':
			return t('ABAC_Granted_Object_Access');
		case 'activated':
			return t('ABAC_Security_Policy_Activated');
		case 'replaced':
			return t('ABAC_Security_Policy_Replaced');
		case 'deactivated':
			return t('ABAC_Security_Policy_Removed');
		case 'enabled':
			return t('Enabled');
		case 'disabled':
			return t('Disabled');
		case 'default-changed':
			return t('ABAC_Default_Label_Changed');
		case 'set':
			return t('ABAC_Xmpp_Peer_Clearance_Set');
		case 'removed':
			return t('ABAC_Xmpp_Peer_Clearance_Removed');
		default:
			return '';
	}
};

const getBaseEventInfo = (event: AbacAuditEvent, t: TFunction) => ({
	id: event._id,
	user: event.actor?.type === 'user' ? event.actor.username : t('System'),
	...(event.actor?.type === 'user' && { userAvatar: <UserAvatar size='x28' userId={event.actor._id} /> }),
	timestamp: new Date(event.ts),
	element: t('ABAC_Room'),
	action: getActionLabel(t, event.data?.find((item) => item.key === 'change')?.value),
	room: undefined,
});

const getActionPerformedFields = (event: Extract<AbacAuditEvent, { t: 'abac.action.performed' }>, t: TFunction) => ({
	name: event.data?.find((item) => item.key === 'subject')?.value?.username ?? '',
	action: getActionLabel(t, event.data?.find((item) => item.key === 'action')?.value),
	room: event.data?.find((item) => item.key === 'object')?.value?.name ?? '',
	element: t('ABAC_room_membership'),
});

const getObjectAttributeChangedFields = (
	event: Extract<AbacAuditEvent, { t: 'abac.object.attribute.changed' }>,
	user: string | undefined,
	t: TFunction,
) => {
	const app = event.data?.find((item) => item.key === 'app')?.value;
	return {
		...(app && { user: t('ABAC_User_via_App', { username: user, appName: app.name ?? app._id }) }),
		name:
			event.data
				?.find((item) => item.key === 'current')
				?.value?.map((item) => item.key)
				.join(', ') ?? t('Empty'),
		room: event.data?.find((item) => item.key === 'room')?.value?.name ?? '',
	};
};

const getAttributeStoreSwitchedFields = (event: Extract<AbacAuditEvent, { t: 'abac.attribute.store.switched' }>, t: TFunction) => ({
	element: t('ABAC_Attribute_Store'),
	action: t('ABAC_Attribute_Store_Switched'),
	name: `${event.data?.find((item) => item.key === 'from')?.value} -> ${event.data?.find((item) => item.key === 'to')?.value}`,
	room: t('ABAC_Rooms_Affected', { count: Number(event.data?.find((item) => item.key === 'roomsAffected')?.value ?? 0) }),
});

const getMembershipEvaluatedFields = (event: Extract<AbacAuditEvent, { t: 'abac.membership.evaluated' }>, t: TFunction) => ({
	element: t('ABAC_room_membership'),
	action: t('ABAC_Membership_Evaluated'),
	name:
		event.data
			?.find((item) => item.key === 'subjects')
			?.value?.map((item) => item.username)
			.join(', ') ?? '',
});

const getSecurityPolicyChangedFields = (event: Extract<AbacAuditEvent, { t: 'abac.security.policy.changed' }>, t: TFunction) => {
	const policy =
		event.data?.find((item) => item.key === 'policy')?.value ?? event.data?.find((item) => item.key === 'previous')?.value ?? undefined;
	const removedValues = event.data?.find((item) => item.key === 'removedValues')?.value ?? [];
	return {
		element: t('ABAC_Security_Policy'),
		name: policy
			? [policy.name, policy.version && t('ABAC_Security_Policy_Version', { version: policy.version })].filter(Boolean).join(' ')
			: '',
		room: removedValues.length
			? t('ABAC_Security_Policy_Values_Removed', { count: removedValues.reduce((count, { values }) => count + values.length, 0) })
			: undefined,
	};
};

const getRoomSecurityLabelsChangedFields = (
	event: Extract<AbacAuditEvent, { t: 'abac.object.security.labels.changed' }>,
	t: TFunction,
) => ({
	element: t('ABAC_Security_Labels'),
	name: '',
	room: event.data?.find((item) => item.key === 'room')?.value?.name ?? '',
});

const getXmppPeerClearanceChangedFields = (event: Extract<AbacAuditEvent, { t: 'abac.xmpp.peer.clearance.changed' }>, t: TFunction) => ({
	element: t('ABAC_Xmpp_Peer_Clearance'),
	name: event.data?.find((item) => item.key === 'domain')?.value ?? '',
});

const getXmppMessageRefusedFields = (event: Extract<AbacAuditEvent, { t: 'abac.xmpp.message.refused' }>, t: TFunction) => {
	const refusal = event.data?.find((item) => item.key === 'refusal')?.value;
	return {
		element: t('ABAC_Xmpp_Message'),
		action: refusal ? t(`ABAC_Xmpp_Message_Refused_${refusal}`) : '',
		name: event.data?.find((item) => item.key === 'domain')?.value ?? '',
		room: event.data?.find((item) => item.key === 'room')?.value?.name ?? '',
	};
};

const LogsPage = () => {
	const { t } = useTranslation();

	const [startDate, setStartDate] = useState<string>(new Date().toISOString().split('T')[0]);
	const [endDate, setEndDate] = useState<string>(new Date().toISOString().split('T')[0]);
	const [preset, setPreset] = useState<DateRangePreset | null>('today');

	const formatDate = useFormatDateAndTime();

	const getLogs = useEndpoint('GET', '/v1/abac/audit');
	const query = useMemo(
		() => ({
			...(startDate && { start: new Date(`${startDate}T00:00:00.000`).toISOString() }),
			...(endDate && { end: new Date(`${endDate}T23:59:59.999`).toISOString() }),
		}),
		[startDate, endDate],
	);

	const queryKey = ABACQueryKeys.logs.list(query);
	const { current, itemsPerPage, setItemsPerPage, setCurrent, ...paginationProps } = usePagination({ resetKey: queryKey });

	const { data: logs, isLoading } = usePaginatedQuery({
		query: {
			queryKey,
			queryFn: (page) => getLogs({ ...query, ...page }),
		},
		itemsKey: 'events',
		offset: current,
		count: itemsPerPage,
	});

	// TODO: Move this mapping from useQuery's old `select` into a usePaginatedQuery `combine`
	const data = logs && {
		events: logs.events.map((event) => {
			const eventInfo = getBaseEventInfo(event, t);
			switch (event.t) {
				case 'abac.attribute.changed':
					return {
						...eventInfo,
						element: t('ABAC_Room_Attribute'),
						name: event.data?.find((item) => item.key === 'attributeKey')?.value ?? '',
					};
				case 'abac.action.performed':
					return { ...eventInfo, ...getActionPerformedFields(event, t) };
				case 'abac.object.attribute.changed':
					return { ...eventInfo, ...getObjectAttributeChangedFields(event, eventInfo.user, t) };
				case 'abac.object.attributes.removed':
					return {
						...eventInfo,
						name:
							event.data
								?.find((item) => item.key === 'current')
								?.value?.map((item) => item.key)
								.join(', ') ?? t('Empty'),
						room: event.data?.find((item) => item.key === 'room')?.value?.name ?? '',
					};
				case 'abac.attribute.store.switched':
					return { ...eventInfo, ...getAttributeStoreSwitchedFields(event, t) };
				case 'abac.membership.evaluated':
					return { ...eventInfo, ...getMembershipEvaluatedFields(event, t) };
				case 'abac.security.policy.changed':
					return { ...eventInfo, ...getSecurityPolicyChangedFields(event, t) };
				case 'abac.object.security.labels.changed':
					return { ...eventInfo, ...getRoomSecurityLabelsChangedFields(event, t) };
				case 'abac.xmpp.peer.clearance.changed':
					return { ...eventInfo, ...getXmppPeerClearanceChangedFields(event, t) };
				case 'abac.xmpp.message.refused':
					return { ...eventInfo, ...getXmppMessageRefusedFields(event, t) };
				default:
					return null;
			}
		}),
		count: logs.count,
		offset: logs.offset,
		total: logs.total,
	};

	return (
		<>
			<FilterBar>
				<FilterBarFilters>
					<InputBox
						type='date'
						placeholder={t('Start_date')}
						value={startDate}
						onChange={(e) => {
							setStartDate((e.target as HTMLInputElement).value);
							setPreset(null);
						}}
					/>
					<InputBox
						type='date'
						placeholder={t('End_date')}
						value={endDate}
						onChange={(e) => {
							setEndDate((e.target as HTMLInputElement).value);
							setPreset(null);
						}}
					/>
					<DateRangePicker
						defaultSelectedKey='today'
						value={preset}
						onPresetChange={setPreset}
						onChange={(range) => {
							setStartDate(range.start);
							setEndDate(range.end);
						}}
					/>
				</FilterBarFilters>
			</FilterBar>
			{(!data || data.events?.length === 0) && !isLoading ? (
				<Box display='flex' justifyContent='center' height='full'>
					<GenericNoResults icon='extended-view' title={t('ABAC_No_logs')} description={t('ABAC_No_logs_description')} />
				</Box>
			) : (
				<>
					<GenericTable>
						<GenericTableHeader>
							<GenericTableHeaderCell>{t('User')}</GenericTableHeaderCell>
							<GenericTableHeaderCell>{t('Action')}</GenericTableHeaderCell>
							<GenericTableHeaderCell>{t('Room')}</GenericTableHeaderCell>
							<GenericTableHeaderCell>{t('ABAC_Element')}</GenericTableHeaderCell>
							<GenericTableHeaderCell>{t('ABAC_Element_Name')}</GenericTableHeaderCell>
							<GenericTableHeaderCell>{t('Timestamp')}</GenericTableHeaderCell>
						</GenericTableHeader>
						<GenericTableBody>
							{data?.events.map((eventInfo) => {
								if (!eventInfo) {
									return null;
								}
								return (
									<GenericTableRow key={eventInfo.id}>
										<GenericTableCell truncate title={eventInfo.user}>
											{eventInfo.userAvatar && (
												<Box is='span' marginInlineEnd={4}>
													{eventInfo.userAvatar}
												</Box>
											)}
											{eventInfo.user}
										</GenericTableCell>
										<GenericTableCell truncate>{eventInfo.action}</GenericTableCell>
										<GenericTableCell truncate>{eventInfo.room}</GenericTableCell>
										<GenericTableCell truncate>{eventInfo.element}</GenericTableCell>
										<GenericTableCell truncate title={eventInfo.name}>
											{eventInfo.name}
										</GenericTableCell>
										<GenericTableCell truncate>{formatDate(eventInfo.timestamp)}</GenericTableCell>
									</GenericTableRow>
								);
							})}
						</GenericTableBody>
					</GenericTable>
					<Pagination
						divider
						current={current}
						itemsPerPage={itemsPerPage}
						count={data?.total || 0}
						onSetItemsPerPage={setItemsPerPage}
						onSetCurrent={setCurrent}
						{...paginationProps}
					/>
				</>
			)}
		</>
	);
};

export default LogsPage;
