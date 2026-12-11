import type { ISecurityLabel } from '@rocket.chat/core-typings';
import { DOMImplementation, DOMParser, XMLSerializer } from '@xmldom/xmldom';
import type { Element } from '@xmldom/xmldom';

import { asConfidentialityLabel, STANAG_4774_NAMESPACE, unsignedBinder } from './binder';
import type { LabelBinder } from './binder';
import { confidentialityLabelElement, labelFromConfidentialityLabel } from './confidentialityLabel';
import { DEFAULT_MAX_LABEL_BYTES, STANAG_4778_BINDING_NAMESPACE, STANAG_4778_XMPP_NAMESPACE, XEP_0258_NAMESPACE } from './constants';
import { sameLabel } from '../catalog';
import { LabelCodecError } from '../errors';
import { displayMarking } from '../marking/displayMarking';
import type { SecurityPolicy } from '../policy/types';

export type BoundEncodeOptions = {
	/** Language of the display marking; the policy's untagged markings fill what it does not define */
	lang?: string;
	binder?: LabelBinder;
};

export type BoundDecodeOptions = {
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
export const encodeBoundSecurityLabel = (
	policy: SecurityPolicy,
	label: ISecurityLabel,
	{ lang, binder = unsignedBinder }: BoundEncodeOptions = {},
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

/** The one child of `parent` named `name` in `namespace`; anything else there is refused. */
const soleChild = (parent: Element, namespace: string, name: string): Element => {
	const children = elementChildren(parent);
	const matches = children.filter(({ namespaceURI, localName }) => namespaceURI === namespace && localName === name);
	if (matches.length !== 1) {
		throw new LabelCodecError('unsupported-binding', `<${parent.localName}> must hold exactly one <${name}>, found ${matches.length}`);
	}
	return matches[0];
};

/**
 * The ADatP-4774 label a STANAG 4778 `<BindingData>` binds to the whole message that carries it, as the public
 * example of the XMPP profile writes it: one binding, one label, unsigned. A binding to part of the message, or one
 * that carries more, is refused. Provisional until G3.
 */
const labelOfBindingData = (root: Element): Element => {
	const information = soleChild(
		soleChild(root, STANAG_4778_XMPP_NAMESPACE, 'BindingDataObject'),
		STANAG_4778_BINDING_NAMESPACE,
		'BindingInformation',
	);
	const binding = soleChild(
		soleChild(information, STANAG_4778_BINDING_NAMESPACE, 'MetadataBindingContainer'),
		STANAG_4778_BINDING_NAMESPACE,
		'MetadataBinding',
	);
	const references = elementChildren(binding).filter(({ localName }) => localName === 'DataReference');
	if (references.some((reference) => (reference.getAttribute('URI') ?? '') !== '')) {
		throw new LabelCodecError('unsupported-binding', 'The binding labels part of the message, not all of it');
	}
	const [label, ...rest] = elementChildren(soleChild(binding, STANAG_4778_BINDING_NAMESPACE, 'Metadata'));
	if (!label || rest.length) {
		throw new LabelCodecError('unsupported-binding', '<Metadata> must hold exactly one ADatP-4774 label');
	}
	return asConfidentialityLabel(label);
};

/**
 * Reads the label a message carries, as an XEP-0258 `<securitylabel>` or a STANAG 4778 `<BindingData>`, as a label of
 * the active policy. The sender's display marking and any equivalent labels are ignored: what is shown is the marking
 * the local policy gives. Throws a {@link LabelCodecError} on anything it cannot read as such a label. Provisional
 * until G3.
 */
export const decodeBoundSecurityLabel = (
	policy: SecurityPolicy,
	xml: string,
	{ binder = unsignedBinder, maxBytes = DEFAULT_MAX_LABEL_BYTES }: BoundDecodeOptions = {},
): ISecurityLabel => {
	const root = parseXml(xml, maxBytes);
	if (root.namespaceURI === STANAG_4778_XMPP_NAMESPACE && root.localName === 'BindingData') {
		return labelFromConfidentialityLabel(policy, labelOfBindingData(root));
	}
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
	{ maxBytes = DEFAULT_MAX_LABEL_BYTES }: Pick<BoundDecodeOptions, 'maxBytes'> = {},
): ISecurityLabel => {
	return labelFromConfidentialityLabel(policy, asConfidentialityLabel(parseXml(xml, maxBytes)));
};

/**
 * Reads the label of a message that may carry it in both forms a peer can use, an XEP-0258 `<securitylabel>` and a
 * STANAG 4778 `<BindingData>`: at most one of each, and both the same label. Nothing when the message carries none.
 * Provisional until G3.
 */
export const decodeMessageSecurityLabel = (
	policy: SecurityPolicy,
	xmls: string[],
	{ binder = unsignedBinder, maxBytes = DEFAULT_MAX_LABEL_BYTES }: BoundDecodeOptions = {},
): ISecurityLabel | undefined => {
	const forms = new Set<string>();
	const labels = xmls.map((xml) => {
		const root = parseXml(xml, maxBytes);
		const form = `${root.namespaceURI} ${root.localName}`;
		if (forms.has(form)) {
			throw new LabelCodecError('malformed', `The message carries more than one <${root.localName}>`);
		}
		forms.add(form);
		return decodeBoundSecurityLabel(policy, xml, { binder, maxBytes });
	});
	const [label, ...others] = labels;
	if (label && others.some((other) => !sameLabel(other, label))) {
		throw new LabelCodecError('malformed', "The forms of the message's label are different labels");
	}
	return label;
};
