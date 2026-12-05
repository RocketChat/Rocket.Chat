import type { ISecurityLabel } from '@rocket.chat/core-typings';
import { DOMImplementation, DOMParser, XMLSerializer } from '@xmldom/xmldom';
import type { Element } from '@xmldom/xmldom';

import { asConfidentialityLabel, STANAG_4774_NAMESPACE, unsignedBinder } from './binder';
import type { LabelBinder } from './binder';
import { confidentialityLabelElement, labelFromConfidentialityLabel } from './confidentialityLabel';
import { LabelCodecError } from '../errors';
import { displayMarking } from '../marking/displayMarking';
import type { SecurityPolicy } from '../policy/types';

export const XEP_0258_NAMESPACE = 'urn:xmpp:sec-label:0';

/** A label is a few hundred bytes; anything far larger is refused before it is parsed */
export const DEFAULT_MAX_LABEL_BYTES = 64 * 1024;

export type EncodeSecurityLabelOptions = {
	/** Language of the display marking; the policy's untagged markings fill what it does not define */
	lang?: string;
	binder?: LabelBinder;
};

export type DecodeSecurityLabelOptions = {
	binder?: LabelBinder;
	maxBytes?: number;
};

const elementChildren = (parent: Element): Element[] =>
	Array.from(parent.childNodes).filter((node): node is Element => node.nodeType === node.ELEMENT_NODE);

const parseXml = (xml: string, maxBytes: number): Element => {
	if (!xml.trim()) {
		throw new LabelCodecError('empty', 'The label is empty');
	}
	if (new TextEncoder().encode(xml).length > maxBytes) {
		throw new LabelCodecError('oversize', `The label is larger than ${maxBytes} bytes`);
	}
	if (/<!DOCTYPE/i.test(xml)) {
		throw new LabelCodecError('malformed', 'A label may not declare a DOCTYPE');
	}
	try {
		const document = new DOMParser({
			onError: (level, message) => {
				if (level !== 'warning') throw new LabelCodecError('malformed', message);
			},
		}).parseFromString(xml, 'text/xml');
		if (!document.documentElement) {
			throw new LabelCodecError('malformed', 'The label has no element');
		}
		return document.documentElement;
	} catch (error) {
		if (error instanceof LabelCodecError) throw error;
		throw new LabelCodecError('malformed', error instanceof Error ? error.message : String(error));
	}
};

const serialize = (element: Element): string => new XMLSerializer().serializeToString(element);

/**
 * Writes a label of the active policy as an XEP-0258 `<securitylabel>`: the display marking the policy gives it, then
 * the ADatP-4774 label inside `<label>`, bound by `binder`. Provisional until G3.
 */
export const encodeSecurityLabel = (
	policy: SecurityPolicy,
	label: ISecurityLabel,
	{ lang, binder = unsignedBinder }: EncodeSecurityLabelOptions = {},
): string => {
	const document = new DOMImplementation().createDocument(XEP_0258_NAMESPACE, 'securitylabel', null);
	const root = document.documentElement as Element;
	const confidentialityLabel = confidentialityLabelElement(document, policy, label);

	const marking = displayMarking(policy, label, { lang });
	const display = document.createElementNS(XEP_0258_NAMESPACE, 'displaymarking');
	display.setAttribute('fgcolor', marking.fgcolor);
	display.setAttribute('bgcolor', marking.bgcolor);
	display.appendChild(document.createTextNode(marking.text));
	root.appendChild(display);

	const labelElement = document.createElementNS(XEP_0258_NAMESPACE, 'label');
	labelElement.appendChild(binder.bind(document, confidentialityLabel));
	root.appendChild(labelElement);
	return serialize(root);
};

/**
 * Reads an XEP-0258 `<securitylabel>` as a label of the active policy. The sender's display marking and any
 * equivalent labels are ignored: what is shown is the marking the local policy gives. Throws a
 * {@link LabelCodecError} on anything it cannot read as such a label. Provisional until G3.
 */
export const decodeSecurityLabel = (
	policy: SecurityPolicy,
	xml: string,
	{ binder = unsignedBinder, maxBytes = DEFAULT_MAX_LABEL_BYTES }: DecodeSecurityLabelOptions = {},
): ISecurityLabel => {
	const root = parseXml(xml, maxBytes);
	if (root.namespaceURI !== XEP_0258_NAMESPACE || root.localName !== 'securitylabel') {
		throw new LabelCodecError('malformed', `Expected <securitylabel xmlns="${XEP_0258_NAMESPACE}">, found <${root.localName}>`);
	}
	const labels = elementChildren(root).filter(
		({ namespaceURI, localName }) => namespaceURI === XEP_0258_NAMESPACE && localName === 'label',
	);
	if (labels.length !== 1) {
		throw new LabelCodecError('malformed', `<securitylabel> must have exactly one <label>, found ${labels.length}`);
	}
	return labelFromConfidentialityLabel(policy, binder.unbind(labels[0]));
};

/**
 * Writes a label of the active policy as a bare ADatP-4774 label, for payloads that carry one outside XEP-0258.
 */
export const encodeConfidentialityLabel = (policy: SecurityPolicy, label: ISecurityLabel): string => {
	const document = new DOMImplementation().createDocument(STANAG_4774_NAMESPACE, 'ConfidentialityLabel', null);
	return serialize(confidentialityLabelElement(document, policy, label));
};

/**
 * Reads a bare ADatP-4774 label as a label of the active policy, as strictly as {@link decodeSecurityLabel}.
 */
export const decodeConfidentialityLabel = (
	policy: SecurityPolicy,
	xml: string,
	{ maxBytes = DEFAULT_MAX_LABEL_BYTES }: Pick<DecodeSecurityLabelOptions, 'maxBytes'> = {},
): ISecurityLabel => {
	return labelFromConfidentialityLabel(policy, asConfidentialityLabel(parseXml(xml, maxBytes)));
};
