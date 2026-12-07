import type { TFunction } from 'i18next';

import type { XmppSecurityEvent } from './xmppSecurityEventRow';
import { domainOfJid, toXmppSecurityEventRow } from './xmppSecurityEventRow';

const t = ((key: string) => key) as unknown as TFunction;

const event = (t: XmppSecurityEvent['t'], data: { key: string; value: unknown }[]) =>
	({ _id: 'event-id', t, ts: '2026-12-07T10:00:00.000Z', actor: { type: 'system' }, data }) as unknown as XmppSecurityEvent;

describe('toXmppSecurityEventRow', () => {
	it('describes an authenticated link by its direction, method and TLS', () => {
		expect(
			toXmppSecurityEventRow(
				event('xmpp.link.established', [
					{ key: 'domain', value: 'allied.example' },
					{ key: 'direction', value: 'inbound' },
					{ key: 'authMethod', value: 'sasl-external' },
					{ key: 'tls', value: true },
				]),
				t,
			),
		).toEqual({
			id: 'event-id',
			ts: '2026-12-07T10:00:00.000Z',
			event: 'XMPP_Security_Event_Link_Established',
			domain: 'allied.example',
			room: '',
			outcome: 'XMPP_Security_Event_Outcome_Authenticated',
			details: 'XMPP_Security_Event_Inbound · XMPP_Security_Event_SASL_External · XMPP_Security_Event_TLS',
		});
	});

	it('tells a link that failed to open from one that was lost, with its error', () => {
		const row = toXmppSecurityEventRow(
			event('xmpp.link.closed', [
				{ key: 'domain', value: 'allied.example' },
				{ key: 'direction', value: 'outbound' },
				{ key: 'outcome', value: 'failed' },
				{ key: 'error', value: 'ECONNREFUSED' },
			]),
			t,
		);

		expect(row.outcome).toBe('XMPP_Security_Event_Outcome_Failed');
		expect(row.details).toBe('XMPP_Security_Event_Outbound · ECONNREFUSED');
	});

	it('gives the reason a server was refused for its certificate', () => {
		const row = toXmppSecurityEventRow(
			event('xmpp.peer.rejected', [
				{ key: 'domain', value: 'rogue.example' },
				{ key: 'direction', value: 'inbound' },
				{ key: 'reason', value: 'untrusted-certificate' },
				{ key: 'detail', value: undefined },
			]),
			t,
		);

		expect(row).toMatchObject({
			domain: 'rogue.example',
			outcome: 'XMPP_Security_Event_Outcome_Refused',
			details: 'XMPP_Security_Event_Inbound · XMPP_Security_Event_Rejected_Untrusted_Certificate',
		});
	});

	it('takes the peer domain of a refused room entry from the occupant address, and names the room', () => {
		const row = toXmppSecurityEventRow(
			event('xmpp.room.join.refused', [
				{ key: 'room', value: { _id: 'rid', name: 'ops' } },
				{ key: 'occupant', value: 'alice@allied.example/laptop' },
				{ key: 'refusal', value: 'not-cleared' },
			]),
			t,
		);

		expect(row).toMatchObject({
			domain: 'allied.example',
			room: 'ops',
			details: 'XMPP_Security_Event_Join_Refused_Not_Cleared · alice@allied.example/laptop',
		});
	});
});

describe('domainOfJid', () => {
	it.each([
		['alice@allied.example/laptop', 'allied.example'],
		['allied.example', 'allied.example'],
		['conference.allied.example/nick', 'conference.allied.example'],
	])('reads the domain of %s', (jid, domain) => {
		expect(domainOfJid(jid)).toBe(domain);
	});
});
