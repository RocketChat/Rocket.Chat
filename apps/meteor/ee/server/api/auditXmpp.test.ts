import { before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

type Route = { options: Record<string, any>; action: (this: Record<string, unknown>) => Promise<any> };

const routes: Record<string, Route> = {};
const findPaginatedXmppAuditEventsInPeriod = sinon.stub();

before(async () => {
	mock.module('../../../server/api/api', {
		namedExports: {
			API: {
				v1: {
					get: (path: string, options: Route['options'], action: Route['action']) => {
						routes[path] = { options, action };
					},
					success: (body: unknown) => ({ statusCode: 200, body }),
				},
			},
		},
	});
	mock.module('../../../server/api/lib/getPaginationItems', {
		namedExports: {
			getPaginationItems: async ({ offset, count }: { offset?: number; count?: number }) => ({ offset: offset ?? 0, count: count ?? 25 }),
		},
	});
	mockModel('ServerEvents', { findPaginatedXmppAuditEventsInPeriod });
	await import('./auditXmpp');
});

const request = (queryParams: Record<string, unknown>) => routes['audit.xmpp'].action.call({ queryParams });

describe('audit.xmpp', () => {
	const event = { _id: 'event-1', t: 'xmpp.peer.rejected', ts: new Date('2026-12-07T10:00:00.000Z'), data: [] };

	beforeEach(() => {
		findPaginatedXmppAuditEventsInPeriod.reset();
		findPaginatedXmppAuditEventsInPeriod.returns({ cursor: { toArray: async () => [event] }, totalCount: Promise.resolve(41) });
	});

	it('is read by auditors only, under the auditing licence, as the other audit endpoints are', () => {
		const { options } = routes['audit.xmpp'];

		expect(options.authRequired).to.be.true;
		expect(options.permissionsRequired).to.deep.equal(['can-audit']);
		expect(options.license).to.deep.equal(['auditing']);
	});

	it('accepts only the XMPP event types as a filter', () => {
		const { query } = routes['audit.xmpp'].options;

		expect(query({ type: 'xmpp.link.closed' })).to.be.true;
		expect(query({ type: 'settings.changed' })).to.be.false;
		expect(query({ start: 'yesterday' })).to.be.false;
	});

	it('reads every XMPP event type of the period, newest first, one page at a time', async () => {
		const result = await request({ start: '2026-12-01T00:00:00.000Z', end: '2026-12-07T23:59:59.999Z', offset: 25, count: 25 });

		expect(
			findPaginatedXmppAuditEventsInPeriod.calledOnceWith(
				{
					types: [
						'xmpp.link.established',
						'xmpp.link.closed',
						'xmpp.peer.rejected',
						'xmpp.room.join.refused',
						'xmpp.room.moderator.granted',
						'xmpp.room.membership.requested',
						'xmpp.room.membership.approved',
						'xmpp.room.membership.denied',
						'xmpp.room.temporary.deleted',
					],
					start: new Date('2026-12-01T00:00:00.000Z'),
					end: new Date('2026-12-07T23:59:59.999Z'),
				},
				{ sort: { ts: -1 }, skip: 25, limit: 25 },
			),
		).to.be.true;
		expect(result.body).to.deep.equal({ events: [event], count: 1, offset: 25, total: 41 });
	});

	it('narrows the read to one event type and a peer domain', async () => {
		await request({ type: 'xmpp.peer.rejected', domain: ' allied.example ' });

		const [filter] = findPaginatedXmppAuditEventsInPeriod.firstCall.args;
		expect(filter.types).to.deep.equal(['xmpp.peer.rejected']);
		expect(filter.domain).to.equal('allied.example');
		expect(filter.start).to.deep.equal(new Date(0));
	});
});
