import type Element from 'ltx/lib/Element';

import { xml } from '../xml/build';
import { NS_DATA_FORMS } from '../xml/namespaces';

/** XEP-0077 in-band registration, which XEP-0045 §7.10 uses to ask for membership of a room */
export const NS_REGISTER = 'jabber:iq:register';
/** The FORM_TYPE of a room registration form (XEP-0045 §16.5.1) */
export const NS_MUC_REGISTER = 'http://jabber.org/protocol/muc#register';

/** What a user tells the room's owners about themself when asking for membership (fmn-spiral-6 managed-rooms R12) */
export type MucRegistration = {
	nick: string;
	firstName?: string;
	lastName?: string;
	email?: string;
	url?: string;
	faqEntry?: string;
};

export type MucRegisterRequest =
	| { kind: 'form' }
	| { kind: 'submit'; registration: MucRegistration }
	| { kind: 'cancel' }
	| { kind: 'remove' };

export type MucRegisterError = { condition: 'bad-request'; text: string };

/**
 * Whether a user may ask for membership of a room, or, once they submitted the form, whether the request reached its owners.
 * `conflict` means they already are a member.
 */
export type MucRegistrationOutcome =
	| { ok: true }
	| { ok: false; condition: 'conflict' | 'not-allowed' | 'forbidden' | 'item-not-found' | 'internal-server-error' };

const FIELD = {
	nick: 'muc#register_roomnick',
	firstName: 'muc#register_first',
	lastName: 'muc#register_last',
	email: 'muc#register_email',
	url: 'muc#register_url',
	faqEntry: 'muc#register_faqentry',
} as const satisfies Record<keyof MucRegistration, string>;

/**
 * Reads a registration request: the form asked for, a form submitted or cancelled (XEP-0045 §7.10), or a membership given up
 * (XEP-0077 §3.2)
 */
export function parseRegisterQuery(iq: Element): MucRegisterRequest | MucRegisterError {
	if (iq.attrs.type === 'get') {
		return { kind: 'form' };
	}
	const query = iq.getChild('query', NS_REGISTER);
	if (query?.getChild('remove')) {
		return { kind: 'remove' };
	}
	const form = query?.getChild('x', NS_DATA_FORMS);
	if (form?.attrs.type === 'cancel') {
		return { kind: 'cancel' };
	}
	if (form?.attrs.type !== 'submit') {
		return { condition: 'bad-request', text: 'Expected a submitted muc#register form' };
	}
	const fields = new Map<string, string>();
	for (const field of form.getChildren('field')) {
		const values = field.getChildren('value').map((value) => value.getText());
		fields.set(field.attrs.var ?? '', values.join('\n').trim());
	}
	const formType = fields.get('FORM_TYPE');
	if (formType !== undefined && formType !== NS_MUC_REGISTER) {
		return { condition: 'bad-request', text: `Unknown form ${formType}` };
	}
	const nick = fields.get(FIELD.nick);
	if (!nick) {
		return { condition: 'bad-request', text: 'A nickname is required' };
	}
	const registration: MucRegistration = { nick };
	for (const key of ['firstName', 'lastName', 'email', 'url', 'faqEntry'] as const) {
		const value = fields.get(FIELD[key]);
		if (value) {
			registration[key] = value;
		}
	}
	return { kind: 'submit', registration };
}

/** The registration form (XEP-0045 §7.10, Example 70); only the nickname is required */
export function buildRegisterForm(iq: Element): Element {
	const field = (name: string, type: string, label: string, required = false) =>
		xml('field', { var: name, type, label }, required ? xml('required', {}) : undefined);
	return xml(
		'iq',
		{ type: 'result', id: iq.attrs.id, from: iq.attrs.to, to: iq.attrs.from },
		xml(
			'query',
			{ xmlns: NS_REGISTER },
			xml('instructions', {}, "Ask the room's owners to make you a member. They will be told who you are and what you enter here."),
			xml(
				'x',
				{ xmlns: NS_DATA_FORMS, type: 'form' },
				xml('title', {}, 'Membership request'),
				xml('field', { var: 'FORM_TYPE', type: 'hidden' }, xml('value', {}, NS_MUC_REGISTER)),
				field(FIELD.nick, 'text-single', 'Desired nickname', true),
				field(FIELD.firstName, 'text-single', 'Given name'),
				field(FIELD.lastName, 'text-single', 'Family name'),
				field(FIELD.email, 'text-single', 'Email address'),
				field(FIELD.url, 'text-single', 'A web page'),
				field(FIELD.faqEntry, 'text-multi', 'FAQ entry'),
			),
		),
	);
}

/** The answer to a member asking for the form: they are registered already (XEP-0045 §7.10, Example 69) */
export function buildRegistered(iq: Element): Element {
	return xml(
		'iq',
		{ type: 'result', id: iq.attrs.id, from: iq.attrs.to, to: iq.attrs.from },
		xml('query', { xmlns: NS_REGISTER }, xml('registered', {})),
	);
}
