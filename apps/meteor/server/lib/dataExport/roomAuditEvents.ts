import { writeFile } from 'node:fs/promises';

import type { IAuditServerActor, IRoom, IServerEvent, IUser } from '@rocket.chat/core-typings';
import { ServerEvents } from '@rocket.chat/models';
import { escapeHTML } from '@rocket.chat/tools';

import { hasAllPermissionAsync, hasPermissionAsync } from '../authorization/hasPermission';
import { i18n } from '../i18n';

/** Who caused an audit event, without the network details of a user */
type RoomAuditEventActor = Pick<IAuditServerActor, 'type'> & { _id?: string; username?: string; reason?: string };

export type RoomAuditEventData = {
	ts: Date;
	event: string;
	actor?: RoomAuditEventActor;
	details: Record<string, unknown>;
};

const toActor = (actor: IAuditServerActor): RoomAuditEventActor => {
	switch (actor.type) {
		case 'user':
			return { type: 'user', _id: actor._id, username: actor.username };
		case 'app':
			return { type: 'app', _id: actor._id, ...(actor.reason && { reason: actor.reason }) };
		case 'system':
			return { type: 'system', ...(actor.reason && { reason: actor.reason }) };
	}
};

const isTheRoom = (value: unknown, rid: IRoom['_id']): boolean =>
	typeof value === 'object' && value !== null && '_id' in value && value._id === rid;

/** One audit event of the room as the export gives it (fmn-spiral-6 accounting R5) */
export const getRoomAuditEventData = (event: IServerEvent, rid: IRoom['_id']): RoomAuditEventData => {
	const details: Record<string, unknown> = {};
	for (const { key, value } of event.data ?? []) {
		if ((key === 'room' || key === 'object') && isTheRoom(value, rid)) {
			continue;
		}
		details[key] = value;
	}

	return {
		ts: event.ts,
		event: event.t,
		...(event.actor && { actor: toActor(event.actor) }),
		details,
	};
};

const describeActor = (actor: RoomAuditEventActor | undefined): string => {
	if (!actor) {
		return '';
	}
	const name = actor.username ?? actor._id ?? actor.type;
	return actor.reason ? `${name} (${actor.reason})` : name;
};

const describeValue = (value: unknown): string => {
	if (typeof value === 'string') {
		return value;
	}
	if (value === null || value === undefined) {
		return '-';
	}
	return JSON.stringify(value);
};

/** The room's audit events as the section that follows its messages in an export (fmn-spiral-6 accounting R5) */
export const exportRoomAuditEvents = (type: 'json' | 'html', events: RoomAuditEventData[]): string => {
	if (type === 'json') {
		return JSON.stringify({ auditEvents: events });
	}

	const section = [`<h2>${escapeHTML(i18n.t('Room_audit_events'))}</h2>`];
	if (!events.length) {
		section.push(`<p><i>${escapeHTML(i18n.t('Room_audit_events_none'))}</i></p>`);
	}

	for (const { ts, event, actor, details } of events) {
		const lines = Object.entries(details)
			.filter(([, value]) => value !== undefined)
			.map(([key, value]) => `<br/>${escapeHTML(key)}: ${escapeHTML(describeValue(value))}`);
		section.push(
			`<p><strong>${escapeHTML(event)}</strong> (${new Date(ts).toUTCString()}) ${escapeHTML(describeActor(actor))}${lines.join('')}</p>`,
		);
	}

	return section.join('\n');
};

/** Which audit events the exporter may read, as the audit API grants them; undefined when it grants none (fmn-spiral-6 accounting R5) */
const getReadableAuditEvents = async (exporter: IUser): Promise<((event: IServerEvent) => boolean) | undefined> => {
	if (await hasPermissionAsync(exporter, 'can-audit')) {
		return () => true;
	}
	if (await hasAllPermissionAsync(exporter, ['abac-management', 'view-abac-admin-audit'])) {
		return (event) => event.t.startsWith('abac.');
	}
	return undefined;
};

/**
 * Adds the room's audit events of the exported period after its messages, so one document gives the full account of the room,
 * for an exporter allowed to read the audit trail (fmn-spiral-6 accounting R5).
 */
export const exportRoomAuditEventsToFile = async (
	filePath: string,
	type: 'json' | 'html',
	rid: IRoom['_id'],
	start: Date,
	end: Date,
	exporter: IUser,
): Promise<void> => {
	const isReadable = await getReadableAuditEvents(exporter);
	if (!isReadable) {
		return;
	}

	const events = await ServerEvents.findAuditEventsByRoomIdInPeriod(rid, start, end, { sort: { ts: 1 } }).toArray();
	const readable = events.filter(isReadable).map((event) => getRoomAuditEventData(event, rid));

	await writeFile(filePath, `${exportRoomAuditEvents(type, readable)}\n`, {
		encoding: 'utf8',
		flag: 'a',
	});
};
