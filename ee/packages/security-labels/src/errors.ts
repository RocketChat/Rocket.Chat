/**
 * Why a SPIF cannot become the active policy. The codes are stable: the admin UI maps each one to a message.
 */
export type SpifErrorCode =
	| 'empty'
	| 'oversize'
	| 'wrong-type'
	| 'schema'
	| 'unsupported-schema-version'
	| 'no-classifications'
	| 'duplicate-hierarchy'
	| 'same-as-active'
	| 'older-version';

export class SpifError extends Error {
	constructor(
		readonly code: SpifErrorCode,
		message: string,
		readonly line?: number,
	) {
		super(line === undefined ? message : `${message} (line ${line})`);
		this.name = 'SpifError';
	}
}

/**
 * Why a label on the wire cannot be read as, or written from, a label of the active policy. The codes are stable: the
 * XMPP integration maps each one to a stanza error and an audit reason.
 */
export type LabelCodecErrorCode =
	| 'empty'
	| 'oversize'
	| 'malformed'
	| 'unsupported-binding'
	| 'unknown-policy'
	| 'unknown-classification'
	| 'unknown-category';

export class LabelCodecError extends Error {
	constructor(
		readonly code: LabelCodecErrorCode,
		message: string,
	) {
		super(message);
		this.name = 'LabelCodecError';
	}
}

export class UnknownPolicyError extends Error {
	constructor(readonly policyId: string) {
		super(`Unknown security policy: ${policyId}`);
		this.name = 'UnknownPolicyError';
	}
}
