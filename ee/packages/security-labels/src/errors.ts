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

export class UnknownPolicyError extends Error {
	constructor(readonly policyId: string) {
		super(`Unknown security policy: ${policyId}`);
		this.name = 'UnknownPolicyError';
	}
}
