import type Element from 'ltx/lib/Element';

import { xml } from './build';
import { NS_FALLBACK, NS_HINTS, NS_RETRACT } from './namespaces';

/** What a client without XEP-0424 shows in place of a retraction. */
export const RETRACTION_FALLBACK_BODY = 'This person attempted to retract a previous message, but it is unsupported by your client.';

/** The XEP-0424 children marking a message as the retraction of `retractId`; nothing for a plain message. */
export function buildRetraction(retractId?: string): Element[] | undefined {
	if (!retractId) {
		return undefined;
	}
	return [
		xml('retract', { xmlns: NS_RETRACT, id: retractId }),
		xml('fallback', { xmlns: NS_FALLBACK, for: NS_RETRACT }),
		xml('store', { xmlns: NS_HINTS }),
	];
}

export function parseRetractId(message: Element): string | undefined {
	return message.getChild('retract', NS_RETRACT)?.attrs.id || undefined;
}
