import type { Emitter } from '@rocket.chat/emitter';
import type Element from 'ltx/lib/Element';

import type { ResolvedXMPPServerConfig } from '../config';
import type { XMPPServerEventMap } from '../events';
import { getSubscriptionType, parseAvailabilityPresence, parseChatMessage } from '../handlers/parse';
import { buildCatalogReply, isCatalogRequest } from '../iq/catalog';
import { buildDiscoReply } from '../iq/disco';
import type { DiscoItemsProvider, MucRoomDescriber } from '../iq/disco';
import { buildPingReply, isPing } from '../iq/ping';
import type { Logger } from '../logger';
import { buildStanzaError } from '../xml/errors';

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
};

/**
 * Dispatches authenticated inbound stanzas: MUC-addressed traffic to the MUC
 * layer, IQ disco/ping to auto-replies, and message/presence to typed events.
 */
export class StanzaRouter {
	private readonly logger: Logger;

	constructor(private readonly deps: StanzaRouterDeps) {
		this.logger = deps.logger.child({ component: 'router' });
	}

	dispatch(stanza: Element): void {
		if (this.isMucAddressed(stanza) && this.deps.handleMucStanza?.(stanza)) {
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
		const { to } = stanza.attrs;
		if (!to) {
			return false;
		}
		const domain = to.split('/')[0].split('@').pop();
		return domain === this.deps.config.mucDomain;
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
			this.logger.debug({ id: stanza.attrs.id, type }, 'Unmatched IQ response');
			return;
		}

		if (isPing(stanza)) {
			return this.deps.reply(buildPingReply(stanza));
		}

		if (isCatalogRequest(stanza)) {
			void this.answerCatalog(stanza);
			return;
		}

		const disco = buildDiscoReply(stanza, this.deps.config, this.deps.listPublicRooms, this.deps.describeRoom);
		if (disco) {
			return this.deps.reply(disco);
		}

		// RFC 6120: unknown IQ get/set must be answered with an error, or peers hang
		this.deps.reply(buildStanzaError(stanza, 'service-unavailable', 'cancel'));
	}

	/** Answers a catalog request for this server or a hosted room with the labels the asking server may use (security-labels R19). */
	private async answerCatalog(iq: Element): Promise<void> {
		const { config } = this.deps;
		const bareTo = (iq.attrs.to ?? '').split('/')[0];
		const roomId = bareTo.endsWith(`@${config.mucDomain}`) ? bareTo.split('@')[0] : undefined;
		const requesterDomain = (iq.attrs.from ?? '').split('/')[0].split('@').pop() ?? '';
		const askable = roomId !== undefined || bareTo === config.domain || bareTo === config.mucDomain;
		if (!askable || !config.securityLabelsOn() || !config.delegates.labelCatalog) {
			this.deps.reply(buildStanzaError(iq, 'service-unavailable', 'cancel'));
			return;
		}
		try {
			const catalog = await config.delegates.labelCatalog({ roomId, requesterDomain });
			this.deps.reply(catalog ? buildCatalogReply(iq, catalog) : buildStanzaError(iq, 'item-not-found', 'cancel'));
		} catch (err) {
			this.logger.error({ err }, 'Label catalog failed');
			this.deps.reply(buildStanzaError(iq, 'internal-server-error', 'wait'));
		}
	}
}
