import type Element from 'ltx/lib/Element';

import { xml } from './build';
import { NS_SEC_LABEL, NS_STANAG_4774, NS_STANAG_4778_BINDING, NS_STANAG_4778_XMPP } from './namespaces';

/**
 * The labels a stanza carries, left opaque: what they mean is decided outside the protocol core (ADR SL-0001). A label
 * comes as an XEP-0258 `<securitylabel>` or as a STANAG 4778 `<BindingData>`, the XEP-0258 one first when both are
 * present; every one is returned in `all`, so the caller can refuse labels that disagree (security-labels R2, R23).
 */
export function parseSecurityLabel(stanza: Element): { label: Element; all: Element[] } | undefined {
	const all = [...stanza.getChildren('securitylabel', NS_SEC_LABEL), ...stanza.getChildren('BindingData', NS_STANAG_4778_XMPP)];
	return all.length ? { label: all[0], all } : undefined;
}

/** The ADatP-4774 label an XEP-0258 `<securitylabel>` carries in its `<label>`, if it carries one. */
function confidentialityLabelOf(securityLabel: Element): Element | undefined {
	return securityLabel
		.getChild('label', NS_SEC_LABEL)
		?.getChildElements()
		.find((child) => child.getNS() === NS_STANAG_4774);
}

/** `confidentialityLabel` bound to the message that carries it, as the STANAG 4778 XMPP profile writes it. */
function bindingDataFor(confidentialityLabel: Element): Element {
	const originator = confidentialityLabel.clone();
	originator.name = 'originatorConfidentialityLabel';
	originator.attrs.xmlns = NS_STANAG_4774;
	return xml(
		'BindingData',
		{ xmlns: NS_STANAG_4778_XMPP },
		xml(
			'BindingDataObject',
			{},
			xml(
				'BindingInformation',
				{ xmlns: NS_STANAG_4778_BINDING },
				xml('MetadataBindingContainer', {}, xml('MetadataBinding', {}, xml('Metadata', {}, originator), xml('DataReference', { URI: '' }))),
			),
		),
	);
}

/**
 * What one outgoing stanza carries for `label`: its own copy of it and, for an XEP-0258 label holding an ADatP-4774
 * label, the same label in a STANAG 4778 binding, so peers that read either form see it (security-labels R1, R22).
 * Nothing when the stanza carries no label.
 */
export function securityLabelChildren(label?: Element): Element[] | undefined {
	if (!label) {
		return undefined;
	}
	const confidentialityLabel = label.is('securitylabel', NS_SEC_LABEL) ? confidentialityLabelOf(label) : undefined;
	return confidentialityLabel ? [label.clone(), bindingDataFor(confidentialityLabel)] : [label.clone()];
}
