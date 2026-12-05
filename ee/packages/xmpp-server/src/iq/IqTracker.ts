import crypto from 'node:crypto';

import type Element from 'ltx/lib/Element';

import { NS_STANZA_ERRORS } from '../xml/namespaces';

/** The peer answered the request with an IQ error. */
export class IqErrorResponse extends Error {
	constructor(
		readonly condition: string,
		readonly response: Element,
	) {
		super(`IQ answered with error: ${condition}`);
		this.name = 'IqErrorResponse';
	}
}

/** No answer came within the time the request allowed. */
export class IqTimeoutError extends Error {
	constructor(readonly to: string) {
		super(`IQ to ${to} timed out`);
		this.name = 'IqTimeoutError';
	}
}

type Pending = {
	to: string;
	resolve: (response: Element) => void;
	reject: (error: Error) => void;
	timer: NodeJS.Timeout;
};

export type IqTrackerDeps = {
	send: (stanza: Element) => Promise<void>;
	timeoutMs: number;
};

const sameAddress = (sentTo: string, from: string | undefined): boolean => {
	if (!from) {
		return false;
	}
	const to = sentTo.toLowerCase();
	const answeredFrom = from.toLowerCase();
	// A request to a bare address may be answered by one of its resources
	return answeredFrom === to || (!to.includes('/') && answeredFrom.split('/')[0] === to);
};

/** The IQ requests this server sent and is still waiting on, each matched to its answer by id and sender. */
export class IqTracker {
	private readonly pending = new Map<string, Pending>();

	constructor(private readonly deps: IqTrackerDeps) {}

	/** Sends a request IQ under a fresh id and settles with its `result`, or rejects with its error, a time-out or a failed send. */
	request(iq: Element, options: { timeoutMs?: number } = {}): Promise<Element> {
		const { to } = iq.attrs;
		if (!to) {
			return Promise.reject(new Error('An IQ request needs a "to" address'));
		}
		const id = crypto.randomUUID();
		iq.attrs.id = id;
		return new Promise<Element>((resolve, reject) => {
			const timer = setTimeout(() => {
				this.pending.delete(id);
				reject(new IqTimeoutError(to));
			}, options.timeoutMs ?? this.deps.timeoutMs);
			this.pending.set(id, { to, resolve, reject, timer });
			this.deps.send(iq).catch((error: Error) => {
				if (this.pending.delete(id)) {
					clearTimeout(timer);
					reject(error);
				}
			});
		});
	}

	/** Settles the request `response` answers; false when it answers none, so the caller may drop it. */
	settle(response: Element): boolean {
		const { id, type, from } = response.attrs;
		const request = id ? this.pending.get(id) : undefined;
		if (!request || (type !== 'result' && type !== 'error') || !sameAddress(request.to, from)) {
			return false;
		}
		this.pending.delete(id);
		clearTimeout(request.timer);
		if (type === 'result') {
			request.resolve(response);
		} else {
			const condition = response
				.getChild('error')
				?.getChildElements()
				.find((child) => child.attrs.xmlns === NS_STANZA_ERRORS)?.name;
			request.reject(new IqErrorResponse(condition ?? 'undefined-condition', response));
		}
		return true;
	}

	/** Rejects every request still waiting, as when the server stops. */
	cancelAll(error: Error): void {
		for (const { reject, timer } of this.pending.values()) {
			clearTimeout(timer);
			reject(error);
		}
		this.pending.clear();
	}
}
