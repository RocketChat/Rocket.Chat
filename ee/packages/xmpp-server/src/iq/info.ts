import type Element from 'ltx/lib/Element';

import type { ResolvedXMPPServerConfig, UserCard } from '../config';
import type { IqRegistry } from './IqRegistry';
import { xml } from '../xml/build';
import { NS_LAST_ACTIVITY, NS_TIME, NS_VCARD } from '../xml/namespaces';

const resultFor = (iq: Element, ...children: Element[]): Element =>
	xml('iq', { from: iq.attrs.to, to: iq.attrs.from, id: iq.attrs.id, type: 'result' }, ...children);

/** XEP-0202: the server's time, always given in UTC. */
export function buildTimeReply(iq: Element, now: Date): Element {
	return resultFor(iq, xml('time', { xmlns: NS_TIME }, xml('tzo', {}, '+00:00'), xml('utc', {}, `${now.toISOString().slice(0, 19)}Z`)));
}

/** XEP-0012 section 5: asked of a server, last activity is how long it has been running. */
export function buildLastActivityReply(iq: Element, seconds: number): Element {
	return resultFor(iq, xml('query', { xmlns: NS_LAST_ACTIVITY, seconds: String(Math.max(0, Math.floor(seconds))) }));
}

/** XEP-0054: a vCard holding only the fields the user's record gives. */
export function buildVCardReply(iq: Element, card: UserCard): Element {
	const vcard = xml('vCard', { xmlns: NS_VCARD });
	if (card.fullName) {
		vcard.cnode(xml('FN', {}, card.fullName));
	}
	if (card.nickname) {
		vcard.cnode(xml('NICKNAME', {}, card.nickname));
	}
	return resultFor(iq, vcard);
}

const bareOf = (address: string | undefined): string => (address ?? '').split('/')[0];

/**
 * Registers the information handlers of fmn-spiral-6 info-handlers: time and last activity for the server itself, and
 * a user's vCard for whoever the integration layer says may read it. Anything else is left unanswered here.
 */
export function registerInfoHandlers(
	registry: IqRegistry,
	deps: { config: ResolvedXMPPServerConfig; uptimeSeconds: () => number; now?: () => Date },
): void {
	const { config } = deps;
	const toServer = (iq: Element) => iq.attrs.to === config.domain;

	registry.register('get', 'time', NS_TIME, (iq) => (toServer(iq) ? buildTimeReply(iq, deps.now?.() ?? new Date()) : undefined));
	registry.register('get', 'query', NS_LAST_ACTIVITY, (iq) =>
		toServer(iq) ? buildLastActivityReply(iq, deps.uptimeSeconds()) : undefined,
	);
	registry.register('get', 'vCard', NS_VCARD, async (iq) => {
		const to = bareOf(iq.attrs.to);
		const at = to.lastIndexOf('@');
		const { describeUser } = config.delegates;
		if (at <= 0 || to.slice(at + 1) !== config.domain || !describeUser || !iq.attrs.from) {
			return undefined;
		}
		const card = await describeUser({ localpart: to.slice(0, at), requesterJid: bareOf(iq.attrs.from) });
		return card && buildVCardReply(iq, card);
	});
}
