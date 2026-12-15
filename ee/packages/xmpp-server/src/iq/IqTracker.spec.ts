import { parse } from 'ltx';
import type Element from 'ltx/lib/Element';

import { IqErrorResponse, IqTimeoutError, IqTracker } from './IqTracker';
import { xml } from '../xml/build';

const p = (s: string): Element => parse(s) as unknown as Element;

const setup = (send: (stanza: Element) => Promise<void> = async () => undefined) => {
	const sent: Element[] = [];
	const tracker = new IqTracker({
		send: (stanza) => {
			sent.push(stanza);
			return send(stanza);
		},
		timeoutMs: 1_000,
	});
	return { tracker, sent };
};

const get = (to: string) => xml('iq', { type: 'get', from: 'rc.tld', to }, xml('time', { xmlns: 'urn:xmpp:time' }));

describe('IqTracker (fmn-spiral-6 WI-6.1)', () => {
	afterEach(() => {
		jest.useRealTimers();
	});

	it('settles a request with the result its addressee sends under the same id', async () => {
		const { tracker, sent } = setup();
		const answer = tracker.request(get('peer.tld'));
		const { id } = sent[0].attrs;
		expect(id).toEqual(expect.any(String));

		expect(tracker.settle(p(`<iq type='result' id='${id}' from='peer.tld' to='rc.tld'><time xmlns='urn:xmpp:time'/></iq>`))).toBe(true);
		await expect(answer).resolves.toMatchObject({ attrs: { type: 'result', id } });
	});

	it('ignores an answer from anyone but the addressee, or under an unknown id', async () => {
		const { tracker, sent } = setup();
		const answer = tracker.request(get('peer.tld'));
		const { id } = sent[0].attrs;

		expect(tracker.settle(p(`<iq type='result' id='${id}' from='evil.tld' to='rc.tld'/>`))).toBe(false);
		expect(tracker.settle(p(`<iq type='result' id='unknown' from='peer.tld' to='rc.tld'/>`))).toBe(false);
		expect(tracker.settle(p(`<iq type='result' id='${id}' from='PEER.tld' to='rc.tld'/>`))).toBe(true);
		await expect(answer).resolves.toBeDefined();
	});

	it('accepts an answer from a resource of a bare addressee, but not from another resource of a full one', async () => {
		const { tracker, sent } = setup();
		const bare = tracker.request(get('alice@peer.tld'));
		const full = tracker.request(get('alice@peer.tld/pc'));

		expect(tracker.settle(p(`<iq type='result' id='${sent[0].attrs.id}' from='alice@peer.tld/phone'/>`))).toBe(true);
		expect(tracker.settle(p(`<iq type='result' id='${sent[1].attrs.id}' from='alice@peer.tld/phone'/>`))).toBe(false);
		expect(tracker.settle(p(`<iq type='result' id='${sent[1].attrs.id}' from='alice@peer.tld/pc'/>`))).toBe(true);
		await expect(Promise.all([bare, full])).resolves.toHaveLength(2);
	});

	it('rejects with the condition of an error answer', async () => {
		const { tracker, sent } = setup();
		const answer = tracker.request(get('peer.tld'));

		tracker.settle(
			p(
				`<iq type='error' id='${sent[0].attrs.id}' from='peer.tld'><error type='cancel'><feature-not-implemented xmlns='urn:ietf:params:xml:ns:xmpp-stanzas'/></error></iq>`,
			),
		);
		await expect(answer).rejects.toMatchObject({ name: 'IqErrorResponse', condition: 'feature-not-implemented' });
		await expect(answer).rejects.toBeInstanceOf(IqErrorResponse);
	});

	it('rejects when no answer comes in time, and forgets the request', async () => {
		jest.useFakeTimers();
		const { tracker, sent } = setup();
		const answer = tracker.request(get('peer.tld'), { timeoutMs: 50 });

		jest.advanceTimersByTime(50);
		await expect(answer).rejects.toBeInstanceOf(IqTimeoutError);
		expect(tracker.settle(p(`<iq type='result' id='${sent[0].attrs.id}' from='peer.tld'/>`))).toBe(false);
	});

	it('rejects when the request cannot be sent, or has no addressee', async () => {
		const { tracker } = setup(() => Promise.reject(new Error('no route')));

		await expect(tracker.request(get('peer.tld'))).rejects.toThrow('no route');
		await expect(tracker.request(xml('iq', { type: 'get' }))).rejects.toThrow('"to"');
	});

	it('rejects every waiting request when cancelled', async () => {
		const { tracker } = setup();
		const answers = [tracker.request(get('a.tld')), tracker.request(get('b.tld'))];

		tracker.cancelAll(new Error('stopped'));
		await expect(Promise.allSettled(answers)).resolves.toEqual([
			{ status: 'rejected', reason: new Error('stopped') },
			{ status: 'rejected', reason: new Error('stopped') },
		]);
	});
});
