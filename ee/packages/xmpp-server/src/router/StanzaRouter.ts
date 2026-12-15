import type { Emitter } from '@rocket.chat/emitter';
import type Element from 'ltx/lib/Element';

import type { ResolvedXMPPServerConfig } from '../config';
import type { XMPPServerEventMap } from '../events';
import { getSubscriptionType, parseAvailabilityPresence, parseChatMessage } from '../handlers/parse';
import type { IqRegistry } from '../iq/IqRegistry';
import { buildCatalogReply } from '../iq/catalog';
import { buildDiscoReply } from '../iq/disco';
import type { DiscoItemsProvider, MucRoomDescriber } from '../iq/disco';
import { buildPingReply } from '../iq/ping';
import type { Logger } from '../logger';
import { buildStanzaError } from '../xml/errors';
import { NS_DISCO_INFO, NS_DISCO_ITEMS, NS_PING, NS_SEC_LABEL_CATALOG } from '../xml/namespaces';

export type StanzaRouterDeps = {
	config: ResolvedXMPPServerConfig;
	events: Emitter<XMPPServerEventMap>;
	logger: Logger;
	/** Sends a reply stanza back over S2S (routed by its `to` domain). */
	reply: (stanza: Element) => void;
	listPublicRooms: DiscoItemsProvider;
	describeRoom?: MucRoomDescriber;
	/** Returns true when it consumed the MUC-domain stanza. */
	handleMucStanza?: (stanza: Element) => boolean;
	/** The request IQ handlers; the router adds ping, disco and the label catalog to them. */
	iq: IqRegistry;
	/** Settles the request an IQ `result` or `error` answers; false when it answers none. */
	settleIq?: (response: Element) => boolean;
};

/**
 * Dispatches authenticated inbound stanzas: MUC-addressed traffic to the MUC
 * layer, IQ disco/ping to auto-replies, and message/presence to typed events.
 */
export class StanzaRouter {
	private readonly logger: Logger;

	constructor(private readonly deps: StanzaRouterDeps) {
		this.logger = deps.logger.child({ component: 'router' });
		const disco = (iq: Element) => buildDiscoReply(iq, deps.config, deps.listPublicRooms, deps.describeRoom);
		deps.iq.register('get', 'ping', NS_PING, buildPingReply);
		deps.iq.register('get', 'query', NS_DISCO_INFO, disco);
		deps.iq.register('get', 'query', NS_DISCO_ITEMS, disco);
		deps.iq.register('get', 'catalog', NS_SEC_LABEL_CATALOG, (iq) => this.answerCatalog(iq));
	}

	dispatch(stanza: Element): void {
		if (this.isMucAddressed(stanza) && this.deps.handleMucStanza?.(stanza)) {
			return;
		}
		// The forms service takes requests only (fmn-spiral-6 pubsub-forms R1)
		if (this.isPubsubAddressed(stanza) && stanza.name !== 'iq') {
			this.logger.debug({ name: stanza.name }, 'Dropping stanza for the pub-sub service');
			return;
		}

		switch (stanza.name) {
			case 'message':
				return this.handleMessage(stanza);
			case 'presence':
				return this.handlePresence(stanza);
			case 'iq':
				return this.handleIq(stanza);
			default:
				this.logger.debug({ name: stanza.name }, 'Dropping unsupported stanza');
		}
	}

	private isMucAddressed(stanza: Element): boolean {
		return this.domainOf(stanza) === this.deps.config.mucDomain;
	}

	private isPubsubAddressed(stanza: Element): boolean {
		return this.domainOf(stanza) === this.deps.config.pubsubDomain;
	}

	private domainOf(stanza: Element): string | undefined {
		return stanza.attrs.to?.split('/')[0].split('@').pop();
	}

	private handleMessage(stanza: Element): void {
		const message = parseChatMessage(stanza);
		if (!message) {
			this.logger.debug({ id: stanza.attrs.id }, 'Ignoring non-chat or bodyless message');
			return;
		}
		this.deps.events.emit('message.received', message);
	}

	private handlePresence(stanza: Element): void {
		const subscription = getSubscriptionType(stanza);
		const { from, to } = stanza.attrs;
		if (!from || !to) {
			return;
		}

		if (subscription) {
			switch (subscription) {
				case 'subscribe':
					return this.deps.events.emit('presence.subscriptionRequest', { from, to });
				case 'subscribed':
					return this.deps.events.emit('presence.subscribed', { from, to });
				case 'unsubscribe':
				case 'unsubscribed':
					return this.deps.events.emit('presence.unsubscribed', { from, to });
			}
		}

		if (stanza.attrs.type === 'probe') {
			return this.deps.events.emit('presence.probe', { from, to });
		}

		const presence = parseAvailabilityPresence(stanza);
		if (presence) {
			this.deps.events.emit('presence.received', presence);
		}
	}

	private handleIq(stanza: Element): void {
		const { type } = stanza.attrs;
		if (type === 'result' || type === 'error') {
			if (!this.deps.settleIq?.(stanza)) {
				this.logger.debug({ id: stanza.attrs.id, type }, 'Unmatched IQ response');
			}
			return;
		}
		if (type !== 'get' && type !== 'set') {
			this.deps.reply(buildStanzaError(stanza, 'bad-request', 'modify'));
			return;
		}

		// While forms are off the service answers nothing but this (fmn-spiral-6 pubsub-forms R1)
		if (this.isPubsubAddressed(stanza) && !this.deps.config.formsOn()) {
			this.deps.reply(buildStanzaError(stanza, 'service-unavailable', 'cancel'));
			return;
		}
		// RFC 6120: every IQ get/set is answered, with an error when nothing here handles it, or peers hang
		void this.deps.iq.answer(stanza).then((reply) => this.deps.reply(reply));
	}

	/** Answers a catalog request for this server or a hosted room with the labels the asking server may use (security-labels R19). */
	private async answerCatalog(iq: Element): Promise<Element> {
		const { config } = this.deps;
		const bareTo = (iq.attrs.to ?? '').split('/')[0];
		const roomId = bareTo.endsWith(`@${config.mucDomain}`) ? bareTo.split('@')[0] : undefined;
		const requesterDomain = (iq.attrs.from ?? '').split('/')[0].split('@').pop() ?? '';
		const askable = roomId !== undefined || bareTo === config.domain || bareTo === config.mucDomain;
		if (!askable || !config.securityLabelsOn() || !config.delegates.labelCatalog) {
			return buildStanzaError(iq, 'service-unavailable', 'cancel');
		}
		try {
			const catalog = await config.delegates.labelCatalog({ roomId, requesterDomain });
			return catalog ? buildCatalogReply(iq, catalog) : buildStanzaError(iq, 'item-not-found', 'cancel');
		} catch (err) {
			this.logger.error({ err }, 'Label catalog failed');
			return buildStanzaError(iq, 'internal-server-error', 'wait');
		}
	}
}
