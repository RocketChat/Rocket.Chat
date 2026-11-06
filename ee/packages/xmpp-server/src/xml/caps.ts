import { createHash } from 'node:crypto';

import type Element from 'ltx/lib/Element.js';

import { xml } from './build.js';
import { NS_CAPS, NS_CHATSTATES, NS_CONFERENCE, NS_CORRECT, NS_DISCO_INFO, NS_PING } from './namespaces.js';

/** The node a local user's caps name: the software, the same on every workspace (chat-states R13). */
export const CAPS_NODE = 'https://rocket.chat';

export type DiscoIdentity = { category: string; type: string; lang?: string; name?: string };

/** The identity a local user's bare JID is described with (chat-states R6). */
export const LOCAL_USER_IDENTITY: DiscoIdentity = { category: 'account', type: 'registered' };

/** The features a local user's bare JID advertises (chat-states R6), chatstates only while chat states are on (R12). */
export function localUserFeatures(chatStatesEnabled: boolean): string[] {
	return [NS_DISCO_INFO, NS_CAPS, ...(chatStatesEnabled ? [NS_CHATSTATES] : []), NS_PING, NS_CORRECT, NS_CONFERENCE];
}

// XEP-0115 §5.1 orders by "i;octet" (RFC 4790), which differs from UTF-16 order outside the BMP
const compareOctets = (a = '', b = ''): number => Buffer.compare(Buffer.from(a), Buffer.from(b));

const compareIdentities = (a: DiscoIdentity, b: DiscoIdentity): number =>
	compareOctets(a.category, b.category) || compareOctets(a.type, b.type) || compareOctets(a.lang, b.lang) || compareOctets(a.name, b.name);

/** The XEP-0115 §5.1 verification string (SHA-1, base64) of an entity with no extended service discovery forms. */
export function computeCapsVer(identities: readonly DiscoIdentity[], features: readonly string[]): string {
	const input = [
		...[...identities].sort(compareIdentities).map(({ category, type, lang = '', name = '' }) => `${category}/${type}/${lang}/${name}<`),
		...[...features].sort(compareOctets).map((feature) => `${feature}<`),
	].join('');

	return createHash('sha1').update(input, 'utf8').digest('base64');
}

/** The ver of a local user's caps (chat-states R13). */
export function localUserCapsVer(chatStatesEnabled: boolean): string {
	return computeCapsVer([LOCAL_USER_IDENTITY], localUserFeatures(chatStatesEnabled));
}

/** The disco#info node `<node>#<ver>` that a local user's caps point to (chat-states R14). */
export function capsNodeOf(ver: string): string {
	return `${CAPS_NODE}#${ver}`;
}

/** The `<c/>` a local user's presence carries (chat-states R13). */
export function buildCaps(ver: string): Element {
	return xml('c', { xmlns: NS_CAPS, hash: 'sha-1', node: CAPS_NODE, ver });
}
