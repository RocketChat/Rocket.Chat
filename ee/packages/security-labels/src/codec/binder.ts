import type { Document, Element } from '@xmldom/xmldom';

import { LabelCodecError } from '../errors';

export const STANAG_4774_NAMESPACE = 'urn:nato:stanag:4774:confidentialitymetadatalabel:1:0';

const LABEL_ELEMENT_NAMES = ['ConfidentialityLabel', 'originatorConfidentialityLabel'];

/**
 * How an ADatP-4774 label is bound to the data it labels inside an XEP-0258 `<label>`. ADatP-4778.2 decides
 * whether that binding is signed; until its text is available (gate G3) only the unsigned binder exists, and a
 * signed one replaces it without touching the label codec.
 */
export type LabelBinder = {
	/** Returns what goes inside `<label>` for this ADatP-4774 label */
	bind: (document: Document, confidentialityLabel: Element) => Element;
	/** Returns the ADatP-4774 label inside `<label>`, or throws a {@link LabelCodecError} when the binding cannot be accepted */
	unbind: (label: Element) => Element;
};

const elementChildren = (parent: Element): Element[] =>
	Array.from(parent.childNodes).filter((node): node is Element => node.nodeType === node.ELEMENT_NODE);

/**
 * Accepts `element` only if it is an ADatP-4774 label.
 */
export const asConfidentialityLabel = (element: Element): Element => {
	if (element.namespaceURI !== STANAG_4774_NAMESPACE || !LABEL_ELEMENT_NAMES.includes(element.localName ?? '')) {
		throw new LabelCodecError(
			'unsupported-binding',
			`Expected an ADatP-4774 label, found <${element.localName}> in ${element.namespaceURI ?? 'no namespace'}`,
		);
	}
	return element;
};

/**
 * Carries the ADatP-4774 label as the only child of `<label>`, with no signature. Provisional until G3.
 */
export const unsignedBinder: LabelBinder = {
	bind: (_document, confidentialityLabel) => confidentialityLabel,
	unbind: (label) => {
		const [child, ...rest] = elementChildren(label);
		if (!child || rest.length) {
			throw new LabelCodecError('unsupported-binding', '<label> must hold exactly one ADatP-4774 label');
		}
		return asConfidentialityLabel(child);
	},
};
