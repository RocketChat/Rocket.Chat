/**
 * Readable sentences for the engine's fixed refusal and seat-status codes.
 * Unknown codes show one generic readable line with the code in a details line.
 */
export const UNKNOWN_ENGINE_REFUSAL_TEXT = 'The engine could not complete this check.';

const ENGINE_REFUSAL_TEXT: Readonly<Record<string, string>> = {
	'fence-closed': 'The engine fence is closed; ask an operator to check the engine.',
	'seat-unprovisioned': 'This place has not been provisioned on the engine yet.',
	'seat-provisioned': 'This place is provisioned and waiting for an agent.',
	'seat-retired': 'This place is retired and cannot be used again.',
	'seat-poisoned': 'The engine refused a corrupted revision for this place.',
	'seat-head-poisoned': 'The engine refused a corrupted head revision for this place.',
	'seat-closed': 'This place is closed on the engine.',
	'seat-no-model-route': 'This place has no model route configured on the engine.',
	'seat-claimed-elsewhere': 'This place is already claimed by another agent.',
	'seat-not-provisioned': 'This place is not provisioned on the engine.',
	'seat-not-claimed': 'This place is not claimed by this agent.',
	'seat-record-unavailable': 'The engine could not read the agent record right now.',
	'seat-checkpoint-mismatch': 'The engine checkpoint does not match its local state.',
	'engine-no-supervisor': 'The engine supervisor is offline.',
	'record-disabled': 'This agent is turned off on the engine.',
	'record-draft': 'This agent revision is still a draft.',
	'record-malformed-at-head': 'The engine rejected the published agent record as invalid.',
	'record-too-large': 'The agent record exceeds the engine size limit.',
	'head-body-unavailable': 'The engine could not load the published revision body.',
	'digest-mismatch': 'The revision digest did not match what the engine expected.',
	'room-not-allowed': 'None of the agent channels are allowed by the engine installation.',
	'spend-paused': 'Daily spend limit reached; answers are paused until reset.',
	'spend-unavailable': 'Spend tracking is temporarily unavailable on the engine.',
	'control-closed': 'The engine control plane is closed.',
	'control-unknown': 'The engine could not verify control-plane state.',
	'pairing-unconfirmed': 'App pairing is not confirmed by the engine yet.',
	'pairing-pending': 'Waiting for the engine to finish pairing with this workspace.',
	'pairing-refused': 'The engine refused pairing for this place.',
	'pairing-key-superseded': 'The pairing key was replaced and is refreshing.',
	'source-unavailable': 'The engine could not reach the workspace record endpoint.',
	'source-credential-refused': 'The engine credential was refused by the workspace.',
	'source-seat-not-found': 'The workspace no longer recognizes this place.',
	'source-timeout': 'The engine timed out while reading the agent record.',
	'source-transport-error': 'Network error while the engine read the agent record.',
	'below-checkpoint': 'The published revision is older than the engine checkpoint.',
	'version-counter-future': 'The revision version is too far ahead of engine time.',
	'read-superseded': 'A newer revision superseded the engine read; retrying.',
	'observation-missing': 'The latest engine report does not include this place.',
	'observation-disagrees': 'The engine report disagrees with this workspace record.',
	'report-stale': 'The engine has not reported within the last 120 seconds.',
	'bot-invalid': 'The reserved bot account failed integrity checks.',
	'room-invalid': 'One of the agent channels is no longer eligible or the bot is not a member.',
	'head-not-published': 'Setup did not finish publishing a revision.',
	'waiting-for-engine': 'Waiting for the engine to pick up the latest revision.',
	'awaiting-app-proof': 'Engine accepted the revision; waiting for the Rocket.Chat app to confirm.',
	'awaiting-first-question': 'Engine accepted the revision; ready for its first question.',
	'awaiting-engine-confirmation': 'Waiting for the engine to confirm this agent is turned off.',
};

const PARENTHETICAL_CODE_RE = /^(.*)\s+\(([a-z][a-z0-9-]+)\)$/;
const RAW_CODE_RE = /^[a-z][a-z0-9-]+$/;

export type FormattedEngineRefusal = {
	summary: string;
	details?: string;
};

export function describeEngineRefusalReason(code: string): FormattedEngineRefusal {
	const direct = ENGINE_REFUSAL_TEXT[code];
	if (direct) {
		return { summary: direct };
	}
	if (code.startsWith('seat-journal-')) {
		return {
			summary: 'The engine seat journal reported an error.',
			details: `Details: ${code}`,
		};
	}
	return {
		summary: UNKNOWN_ENGINE_REFUSAL_TEXT,
		details: `Details: ${code}`,
	};
}

export function formatEngineRefusalReason(code: string): string {
	const { summary, details } = describeEngineRefusalReason(code);
	return details ? `${summary} ${details}` : summary;
}

/**
 * Turns server and engine refusal errors into readable toast text.
 * Preserves server-supplied sentences with their fixed errorType code, and expands any
 * fixed engine refusal code (known or unknown) into readable text with a Details suffix when unknown.
 */
export function formatActionErrorMessage(error: unknown): unknown {
	const { error: sentence, errorType } = (error ?? {}) as { error?: unknown; errorType?: unknown };
	if (typeof sentence === 'string') {
		const trimmed = sentence.trim();
		if (RAW_CODE_RE.test(trimmed)) {
			const formatted = formatEngineRefusalReason(trimmed);
			return typeof errorType === 'string' ? `${formatted} (${errorType})` : formatted;
		}
		const match = PARENTHETICAL_CODE_RE.exec(trimmed);
		if (match) {
			const [, prefix, embeddedCode] = match;
			const expanded = formatEngineRefusalReason(embeddedCode);
			const readable = `${prefix}: ${expanded}`;
			return typeof errorType === 'string' ? `${readable} (${errorType})` : readable;
		}
		if (typeof errorType === 'string') {
			return `${sentence} (${errorType})`;
		}
		return sentence;
	}
	if (typeof errorType === 'string') {
		return formatEngineRefusalReason(errorType);
	}
	return error;
}
