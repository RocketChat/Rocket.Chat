import crypto from 'node:crypto';

import type Element from 'ltx/lib/Element';

import { xml } from '../xml/build';
import { NS_DATA_FORMS } from '../xml/namespaces';

/** XEP-0115 entity capabilities. */
export const NS_CAPS = 'http://jabber.org/protocol/caps';

/** The software this server's capabilities belong to (fmn-spiral-6 info-handlers R6) */
export const CAPS_NODE = 'https://rocket.chat';

const byOctets = (a: string, b: string): number => Buffer.compare(Buffer.from(a), Buffer.from(b));

const compareFields = (a: string[], b: string[]): number => {
	for (let i = 0; i < a.length; i++) {
		const order = byOctets(a[i], b[i]);
		if (order !== 0) {
			return order;
		}
	}
	return 0;
};

const formTypeOf = (form: Element): string | undefined =>
	form
		.getChildren('field')
		.find((field) => field.attrs.var === 'FORM_TYPE' && field.attrs.type === 'hidden')
		?.getChildText('value') ?? undefined;

/** The verification string of a disco#info answer, as XEP-0115 section 5.1 builds it with SHA-1 (R6) */
export function capsVerification(query: Element): string {
	const identities = query
		.getChildren('identity')
		.map((identity) =>
			[identity.attrs.category, identity.attrs.type, identity.attrs['xml:lang'], identity.attrs.name].map((part) => part ?? ''),
		)
		.sort(compareFields);
	const features = query
		.getChildren('feature')
		.map((feature) => String(feature.attrs.var))
		.sort(byOctets);
	// Section 5.4: a form without a hidden FORM_TYPE takes no part in the hash
	const forms = query
		.getChildren('x', NS_DATA_FORMS)
		.map((form) => ({ form, type: formTypeOf(form) }))
		.filter((entry): entry is { form: Element; type: string } => entry.type !== undefined)
		.sort((a, b) => byOctets(a.type, b.type));

	let text = '';
	for (const identity of identities) {
		text += `${identity.join('/')}<`;
	}
	for (const feature of features) {
		text += `${feature}<`;
	}
	for (const { form, type } of forms) {
		text += `${type}<`;
		const fields = form
			.getChildren('field')
			.filter((field) => field.attrs.var !== 'FORM_TYPE')
			.sort((a, b) => byOctets(String(a.attrs.var), String(b.attrs.var)));
		for (const field of fields) {
			text += `${field.attrs.var}<`;
			for (const value of field
				.getChildren('value')
				.map((v) => v.getText())
				.sort(byOctets)) {
				text += `${value}<`;
			}
		}
	}
	return crypto.createHash('sha1').update(text, 'utf8').digest('base64');
}

/** The capabilities element that names a disco#info answer (R6) */
export function capsElement(query: Element): Element {
	return xml('c', { xmlns: NS_CAPS, hash: 'sha-1', node: CAPS_NODE, ver: capsVerification(query) });
}
