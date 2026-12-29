import { createHash } from 'node:crypto';

import { buildCaps, capsNodeOf, computeCapsVer, localUserCapsVer, localUserFeatures } from './caps.js';

const sha1Base64 = (input: string): string => createHash('sha1').update(input, 'utf8').digest('base64');

describe('caps', () => {
	it('computes the verification string of XEP-0115 §5.2 (R13)', () => {
		const ver = computeCapsVer(
			[{ category: 'client', type: 'pc', name: 'Exodus 0.9.1' }],
			[
				'http://jabber.org/protocol/disco#info',
				'http://jabber.org/protocol/disco#items',
				'http://jabber.org/protocol/muc',
				'http://jabber.org/protocol/caps',
			],
		);

		expect(ver).toBe('QgayPKawpkPSDYmwT/WM94uAlu0=');
	});

	// Recomputed from the literal input string, so a change to the identity or the feature list shows up here
	it("hashes a local user's nameless account/registered identity and sorted features (R13)", () => {
		expect(localUserCapsVer(true)).toBe(
			sha1Base64(
				'account/registered//<' +
					'http://jabber.org/protocol/caps<http://jabber.org/protocol/chatstates<http://jabber.org/protocol/disco#info<' +
					'jabber:x:conference<urn:xmpp:message-correct:0<urn:xmpp:ping<',
			),
		);
	});

	it('leaves chatstates out of the features and the ver while chat states are off (R12)', () => {
		expect(localUserFeatures(false)).not.toContain('http://jabber.org/protocol/chatstates');
		expect(localUserCapsVer(false)).toBe(
			sha1Base64(
				'account/registered//<' +
					'http://jabber.org/protocol/caps<http://jabber.org/protocol/disco#info<' +
					'jabber:x:conference<urn:xmpp:message-correct:0<urn:xmpp:ping<',
			),
		);
		expect(localUserCapsVer(false)).not.toBe(localUserCapsVer(true));
	});

	it('names the rocket.chat node in the caps element and its disco#info node (R13, R14)', () => {
		const ver = localUserCapsVer(true);

		expect(buildCaps(ver).attrs).toEqual({ xmlns: 'http://jabber.org/protocol/caps', hash: 'sha-1', node: 'https://rocket.chat', ver });
		expect(capsNodeOf(ver)).toBe(`https://rocket.chat#${ver}`);
	});
});
