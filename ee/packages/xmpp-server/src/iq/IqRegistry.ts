import type Element from 'ltx/lib/Element';

import { buildStanzaError } from '../xml/errors';

/**
 * Answers one request IQ: the reply, or `undefined` when the request is not for this handler
 * (another handler registered for the same payload may still answer it).
 */
export type IqRequestHandler = (iq: Element) => Element | undefined | Promise<Element | undefined>;

export type IqRequestType = 'get' | 'set';

const keyOf = (type: string, name: string, xmlns: string | undefined): string => `${type} ${name} ${xmlns ?? ''}`;

/** The request IQ handlers of the server, found by the type and the payload element of each request. */
export class IqRegistry {
	private readonly handlers = new Map<string, IqRequestHandler[]>();

	/** Adds a handler for `type` requests whose payload is `<name xmlns=xmlns>`; the returned function removes it. */
	register(type: IqRequestType, name: string, xmlns: string, handler: IqRequestHandler): () => void {
		const key = keyOf(type, name, xmlns);
		this.handlers.set(key, [...(this.handlers.get(key) ?? []), handler]);
		return () => {
			const remaining = (this.handlers.get(key) ?? []).filter((registered) => registered !== handler);
			if (remaining.length) {
				this.handlers.set(key, remaining);
			} else {
				this.handlers.delete(key);
			}
		};
	}

	/**
	 * The reply to a request IQ (RFC 6120 section 8.2.3): what its handler answers, `bad-request` without exactly one
	 * payload, `service-unavailable` when no handler answers, and `internal-server-error` when one fails.
	 */
	async answer(iq: Element): Promise<Element> {
		const payloads = iq.getChildElements();
		if (payloads.length !== 1) {
			return buildStanzaError(iq, 'bad-request', 'modify');
		}
		const [payload] = payloads;
		for (const handler of this.handlers.get(keyOf(iq.attrs.type, payload.name, payload.attrs.xmlns)) ?? []) {
			try {
				const reply = await handler(iq);
				if (reply) {
					return reply;
				}
			} catch {
				return buildStanzaError(iq, 'internal-server-error', 'wait');
			}
		}
		return buildStanzaError(iq, 'service-unavailable', 'cancel');
	}
}
