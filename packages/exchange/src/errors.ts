import { scrubText } from './scrub.js';

export type ExchangeErrorCode =
	/** Settings are missing or empty. Never reached the network. */
	| 'not-configured'
	/** Credentials were rejected. Retrying will not help. */
	| 'authentication-failed'
	/** Authenticated, but not allowed to read this mailbox. Usually a scoping policy. */
	| 'authorization-failed'
	/** The mailbox address does not resolve on the server. */
	| 'mailbox-not-found'
	/** No verified email address is available to use as the mailbox. */
	| 'email-not-verified'
	/** Transport level: DNS, TLS, timeout, connection refused. */
	| 'connection-failed'
	/** The request was refused before connecting, because the provider may not reach that host. */
	| 'host-not-allowed'
	/** NTLM is unusable here: the workspace runs in FIPS mode, which forbids the algorithms it mandates. */
	| 'ntlm-unavailable'
	/** A configured host is not one of Microsoft's own endpoints, so no credential is sent to it. */
	| 'endpoint-not-recognized'
	/** Rate limited beyond one mailbox (the EWS service account, or the Graph token request) and out of retries. */
	| 'rate-limited'
	/** Graph throttled a request for one mailbox and retries ran out. Treated as that mailbox's own throttle. */
	| 'mailbox-rate-limited'
	/** Another sync of the same mailbox is running, on this instance or another. Exchange was never asked. */
	| 'sync-in-progress'
	/** The server answered, but not in a shape we understand. */
	| 'unexpected-response'
	/** The persisted delta cursor is no longer valid. Discard it and resync from scratch. */
	| 'sync-state-invalid';

export class ExchangeError extends Error {
	public readonly code: ExchangeErrorCode;

	public readonly detail?: string;

	public readonly retryAfterMs?: number;

	constructor(code: ExchangeErrorCode, message: string, options?: { detail?: string; retryAfterMs?: number }) {
		super(message);
		this.name = 'ExchangeError';
		this.code = code;
		this.detail = options?.detail === undefined ? undefined : scrubText(options.detail);
		this.retryAfterMs = options?.retryAfterMs;
	}
}

export const isExchangeError = (err: unknown): err is ExchangeError => err instanceof ExchangeError;

export const FATAL_CODES = new Set<string>(['not-configured', 'host-not-allowed', 'authentication-failed', 'rate-limited']);
