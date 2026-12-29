import type { Emitter } from '@rocket.chat/emitter';
import type Element from 'ltx/lib/Element.js';

import type { ResolvedXMPPServerConfig } from '../config.js';
import type { XMPPServerEventMap } from '../events.js';
import {
	getSubscriptionType,
	parseAvailabilityPresence,
	parseChatMessage,
	parseChatStateMessage,
	parseReceivedMessage,
} from '../handlers/parse.js';
import type { ReceivedMessage } from '../handlers/parse.js';
import { buildDiscoReply, buildUserDiscoReply } from '../iq/disco.js';
import type { DiscoItemsProvider, MucRoomDescriber } from '../iq/disco.js';
import { buildPingReply, isPing } from '../iq/ping.js';
import type { Logger } from '../logger.js';
import { buildStanzaError } from '../xml/errors.js';

export type StanzaRouterDeps = {
	config: ResolvedXMPPServerConfig;
	events: Emitter<XMPPServerEventMap>;
	logger: Logger;
	/** Sends a reply stanza back over S2S (routed by its `to` domain). */
	reply: (stanza: Element) => void;
	listPublicRooms: DiscoItemsProvider;
	describeRoom?: MucRoomDescriber;
	chatStatesEnabled: () => boolean;
	/** Told of every `chat` or `normal` message before it is emitted, since any may stop or resume chat states to its sender (chat-states R8). */
	receivedMessage: (message: ReceivedMessage) => void;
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
		const received = parseReceivedMessage(stanza);
		if (received) {
			this.deps.receivedMessage(received);
		}

		const message = parseChatMessage(stanza);
		if (message) {
			this.deps.events.emit('message.received', message);
			return;
		}

		const chatState = parseChatStateMessage(stanza);
		if (chatState) {
			this.deps.events.emit('message.chatState', chatState);
			return;
		}

		this.logger.debug({ id: stanza.attrs.id }, 'Ignoring message that is neither a chat message nor a chat state');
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
			return this.deps.events.emit('presence.probe', { from, to, id: stanza.attrs.id });
		}

		if (stanza.attrs.type === 'error') {
			// RFC 6120 §8.3.2: the defined condition is the error's first child
			const condition = stanza.getChild('error')?.getChildElements()[0]?.getName() ?? 'undefined-condition';
			return this.deps.events.emit('presence.error', { from, to, condition, raw: stanza });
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

		const userDisco = buildUserDiscoReply(stanza, this.deps.config, {
			chatStatesEnabled: this.deps.chatStatesEnabled,
			logger: this.logger,
		});
		if (userDisco) {
			void userDisco.then((reply) => this.deps.reply(reply));
			return;
		}

		const disco = buildDiscoReply(stanza, this.deps.config, this.deps.listPublicRooms, this.deps.describeRoom);
		if (disco) {
			return this.deps.reply(disco);
		}

		// RFC 6120: unknown IQ get/set must be answered with an error, or peers hang
		this.deps.reply(buildStanzaError(stanza, 'service-unavailable', 'cancel'));
	}
}
