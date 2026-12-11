import { before, beforeEach, describe, it, mock } from 'node:test';

import type { IServerEvent, IUser } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const stubs = {
	writeFile: sinon.stub().resolves(),
	translateKey: sinon.stub().callsFake((key: string) => key),
	findAuditEventsByRoomIdInPeriod: sinon.stub(),
	hasPermission: sinon.stub(),
	hasAllPermission: sinon.stub(),
};

let getRoomAuditEventData: typeof import('./roomAuditEvents').getRoomAuditEventData;
let exportRoomAuditEvents: typeof import('./roomAuditEvents').exportRoomAuditEvents;
let exportRoomAuditEventsToFile: typeof import('./roomAuditEvents').exportRoomAuditEventsToFile;

before(async () => {
	mock.module('node:fs/promises', { exports: { writeFile: stubs.writeFile } });
	mock.module('../i18n', { exports: { i18n: { t: stubs.translateKey } } });
	mock.module('../authorization/hasPermission', {
		exports: { hasPermissionAsync: stubs.hasPermission, hasAllPermissionAsync: stubs.hasAllPermission },
	});
	({ getRoomAuditEventData, exportRoomAuditEvents, exportRoomAuditEventsToFile } = await import('./roomAuditEvents'));
});

const rid = 'room-id';
const ts = new Date('2026-12-01T10:00:00.000Z');

const joinRefused = {
	_id: 'event-1',
	_updatedAt: ts,
	t: 'xmpp.room.join.refused',
	ts,
	ip: '0.0.0.0',
	actor: { type: 'system', reason: 'xmpp-federation' },
	data: [
		{ key: 'room', value: { _id: rid, name: 'ops' } },
		{ key: 'occupant', value: 'eve@peer.example/phone' },
		{ key: 'refusal', value: 'not-cleared' },
	],
} as IServerEvent;

const labelsChanged = {
	_id: 'event-2',
	_updatedAt: ts,
	t: 'abac.object.security.labels.changed',
	ts,
	ip: '10.0.0.1',
	actor: { type: 'user', _id: 'admin-id', username: 'admin', ip: '10.0.0.1', useragent: 'browser' },
	data: [
		{ key: 'room', value: { _id: rid, name: 'ops' } },
		{ key: 'change', value: 'default-changed' },
		{ key: 'current', value: { enabled: true } },
	],
} as IServerEvent;

describe('Export - the room audit events section (fmn-spiral-6 accounting R5)', () => {
	it('gives the time, type, actor and details of an event, without repeating the room', () => {
		expect(getRoomAuditEventData(joinRefused, rid)).to.deep.equal({
			ts,
			event: 'xmpp.room.join.refused',
			actor: { type: 'system', reason: 'xmpp-federation' },
			details: { occupant: 'eve@peer.example/phone', refusal: 'not-cleared' },
		});
	});

	it('leaves out the network details of a user actor', () => {
		expect(getRoomAuditEventData(labelsChanged, rid).actor).to.deep.equal({ type: 'user', _id: 'admin-id', username: 'admin' });
	});

	it('writes the events as one JSON line after the messages', () => {
		const events = [getRoomAuditEventData(joinRefused, rid)];

		const line = exportRoomAuditEvents('json', events);

		expect(JSON.parse(line)).to.deep.equal(JSON.parse(JSON.stringify({ auditEvents: events })));
		expect(line).to.not.contain('\n');
	});

	it('writes an empty JSON section when the room has no events in the period', () => {
		expect(exportRoomAuditEvents('json', [])).to.equal('{"auditEvents":[]}');
	});

	it('writes each event as a paragraph under a heading in HTML', () => {
		const html = exportRoomAuditEvents('html', [getRoomAuditEventData(joinRefused, rid), getRoomAuditEventData(labelsChanged, rid)]);

		expect(html).to.equal(
			[
				'<h2>Room_audit_events</h2>',
				`<p><strong>xmpp.room.join.refused</strong> (${ts.toUTCString()}) system (xmpp-federation)<br/>occupant: eve@peer.example/phone<br/>refusal: not-cleared</p>`,
				`<p><strong>abac.object.security.labels.changed</strong> (${ts.toUTCString()}) admin<br/>change: default-changed<br/>current: {&quot;enabled&quot;:true}</p>`,
			].join('\n'),
		);
	});

	it('says so in HTML when the room has no events in the period', () => {
		expect(exportRoomAuditEvents('html', [])).to.equal('<h2>Room_audit_events</h2>\n<p><i>Room_audit_events_none</i></p>');
	});

	it('escapes what a remote peer controls in HTML', () => {
		const event = {
			...joinRefused,
			data: [{ key: 'occupant', value: '<img src=x onerror=alert(1)>@peer.example' }],
		} as IServerEvent;

		const html = exportRoomAuditEvents('html', [getRoomAuditEventData(event, rid)]);

		expect(html).to.contain('&lt;img src=x');
		expect(html).to.not.contain('<img');
	});

	describe('exportRoomAuditEventsToFile', () => {
		const exporter = { _id: 'exporter-id', roles: ['user'] } as IUser;
		const start = new Date('2026-11-01T00:00:00.000Z');
		const end = new Date('2026-12-02T00:00:00.000Z');

		const grant = ({ canAudit, abacAudit }: { canAudit: boolean; abacAudit: boolean }) => {
			stubs.hasPermission.withArgs(exporter, 'can-audit').resolves(canAudit);
			stubs.hasAllPermission.withArgs(exporter, ['abac-management', 'view-abac-admin-audit']).resolves(abacAudit);
		};

		before(() => {
			mockModel('ServerEvents', { findAuditEventsByRoomIdInPeriod: stubs.findAuditEventsByRoomIdInPeriod });
		});

		beforeEach(() => {
			stubs.writeFile.resetHistory();
			stubs.hasPermission.reset();
			stubs.hasAllPermission.reset();
			stubs.findAuditEventsByRoomIdInPeriod.reset();
			stubs.findAuditEventsByRoomIdInPeriod.returns({ toArray: sinon.stub().resolves([joinRefused, labelsChanged]) });
		});

		it('appends every event of the room in the exported period, oldest first, ABAC ones included, for an exporter with can-audit alone', async () => {
			grant({ canAudit: true, abacAudit: false });

			await exportRoomAuditEventsToFile('/export/room.json', 'json', rid, start, end, exporter);

			expect(stubs.findAuditEventsByRoomIdInPeriod.calledOnceWith(rid, start, end, { sort: { ts: 1 } })).to.be.true;
			const [path, content, options] = stubs.writeFile.lastCall.args;
			expect(path).to.equal('/export/room.json');
			expect(content).to.equal(
				`${exportRoomAuditEvents('json', [getRoomAuditEventData(joinRefused, rid), getRoomAuditEventData(labelsChanged, rid)])}\n`,
			);
			expect(options).to.deep.equal({ encoding: 'utf8', flag: 'a' });
		});

		it('appends only the ABAC events for an exporter who may read the ABAC audit trail alone', async () => {
			grant({ canAudit: false, abacAudit: true });

			await exportRoomAuditEventsToFile('/export/room.json', 'json', rid, start, end, exporter);

			expect(stubs.writeFile.lastCall.args[1]).to.equal(`${exportRoomAuditEvents('json', [getRoomAuditEventData(labelsChanged, rid)])}\n`);
		});

		it('writes no section, not even an empty one, for an exporter who may not read the audit trail', async () => {
			grant({ canAudit: false, abacAudit: false });

			await exportRoomAuditEventsToFile('/export/room.html', 'html', rid, start, end, exporter);

			expect(stubs.writeFile.called).to.be.false;
			expect(stubs.findAuditEventsByRoomIdInPeriod.called).to.be.false;
		});
	});
});
