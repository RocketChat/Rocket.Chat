import type Element from 'ltx/lib/Element';

import { NS_SEC_LABEL } from './namespaces';

/**
 * The XEP-0258 `<securitylabel>` a stanza carries, left opaque: what it means is decided outside the protocol core
 * (ADR SL-0001). A stanza with more than one is returned whole in `all`, so the caller can refuse it.
 */
export function parseSecurityLabel(stanza: Element): { label: Element; all: Element[] } | undefined {
	const all = stanza.getChildren('securitylabel', NS_SEC_LABEL);
	return all.length ? { label: all[0], all } : undefined;
}

/** A copy of `label` for one outgoing stanza; nothing when the stanza carries no label. */
export function securityLabelChild(label?: Element): Element | undefined {
	return label?.clone();
}
