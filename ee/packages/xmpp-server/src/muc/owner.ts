import type Element from 'ltx/lib/Element';

import type { MucWhois } from './standing';
import { xml } from '../xml/build';
import { NS_DATA_FORMS, NS_MUC_OWNER, NS_MUC_ROOMCONFIG } from '../xml/namespaces';

/** A hosted room's configuration as its owner sees it in the form (fmn-spiral-6 managed-rooms R11) */
export type MucRoomConfig = {
	name: string;
	description: string;
	/** Public and open, or hidden and members-only (R1) */
	public: boolean;
	passwordProtected: boolean;
	moderated: boolean;
	whois: MucWhois;
	/** Kept when its last member leaves, unless its owner made it temporary under the FMN profile (R15) */
	persistent: boolean;
};

/** What a submitted form changes: only the fields it carries, and the password when it gives one */
export type MucRoomConfigChange = Partial<MucRoomConfig> & { password?: string };

export type MucOwnerRequest =
	| { kind: 'form' }
	| { kind: 'submit'; change: MucRoomConfigChange }
	| { kind: 'cancel' }
	| { kind: 'destroy'; reason?: string };

export type MucOwnerError = { condition: 'bad-request' | 'not-acceptable'; text?: string };

/** A room's configuration, or the error that answers its owner */
export type MucRoomConfigAnswer = { allowed: true; config: MucRoomConfig } | { allowed: false; condition: 'forbidden' | 'item-not-found' };

/** Whether Rocket.Chat made an owner's change, or the error that answers the request */
export type MucOwnerOutcome =
	| { ok: true }
	| { ok: false; condition: 'forbidden' | 'not-allowed' | 'not-acceptable' | 'item-not-found' | 'internal-server-error'; text?: string };

const FIELD = {
	name: 'muc#roomconfig_roomname',
	description: 'muc#roomconfig_roomdesc',
	public: 'muc#roomconfig_publicroom',
	membersOnly: 'muc#roomconfig_membersonly',
	passwordProtected: 'muc#roomconfig_passwordprotectedroom',
	password: 'muc#roomconfig_roomsecret',
	moderated: 'muc#roomconfig_moderatedroom',
	whois: 'muc#roomconfig_whois',
	persistent: 'muc#roomconfig_persistentroom',
} as const;

const WHOIS: ReadonlyArray<string> = ['anyone', 'moderators'];

/** A data-forms boolean (XEP-0004 §3.3), or undefined when the value is none */
const booleanOf = (value: string): boolean | undefined => {
	if (value === '1' || value === 'true') {
		return true;
	}
	if (value === '0' || value === 'false') {
		return false;
	}
	return undefined;
};

/** Reads an owner request: the form asked for, a form submitted or cancelled, or the room's destruction (XEP-0045 §10.2, §10.9) */
export function parseOwnerQuery(iq: Element): MucOwnerRequest | MucOwnerError {
	const query = iq.getChild('query', NS_MUC_OWNER);
	if (iq.attrs.type === 'get') {
		return { kind: 'form' };
	}
	const destroy = query?.getChild('destroy');
	if (destroy) {
		const reason = destroy.getChildText('reason');
		return { kind: 'destroy', ...(reason && { reason }) };
	}
	const form = query?.getChild('x', NS_DATA_FORMS);
	if (!form) {
		return { condition: 'bad-request', text: 'Expected a form or a destroy' };
	}
	if (form.attrs.type === 'cancel') {
		return { kind: 'cancel' };
	}
	if (form.attrs.type !== 'submit') {
		return { condition: 'bad-request', text: 'A form is submitted or cancelled' };
	}

	const fields = new Map<string, string>();
	for (const field of form.getChildren('field')) {
		fields.set(field.attrs.var ?? '', field.getChildText('value') ?? '');
	}
	const formType = fields.get('FORM_TYPE');
	if (formType !== undefined && formType !== NS_MUC_ROOMCONFIG) {
		return { condition: 'bad-request', text: `Unknown form ${formType}` };
	}
	return changeOf(fields);
}

/** The change a submitted form asks for; fields this room does not offer are ignored */
function changeOf(fields: Map<string, string>): { kind: 'submit'; change: MucRoomConfigChange } | MucOwnerError {
	const change: MucRoomConfigChange = {};
	const flag = (name: string): boolean | undefined | MucOwnerError => {
		const value = fields.get(name);
		if (value === undefined) {
			return undefined;
		}
		return booleanOf(value) ?? { condition: 'not-acceptable', text: `${name} is a boolean` };
	};
	const flags = {
		public: flag(FIELD.public),
		membersOnly: flag(FIELD.membersOnly),
		passwordProtected: flag(FIELD.passwordProtected),
		moderated: flag(FIELD.moderated),
		persistent: flag(FIELD.persistent),
	};
	const invalid = Object.values(flags).find((value): value is MucOwnerError => typeof value === 'object');
	if (invalid) {
		return invalid;
	}
	const {
		public: isPublic,
		membersOnly,
		passwordProtected,
		moderated,
		persistent,
	} = flags as Record<keyof typeof flags, boolean | undefined>;

	// A public room is open and a hidden one members-only: the two fields say one thing (R1)
	if (isPublic !== undefined && membersOnly !== undefined && isPublic === membersOnly) {
		return { condition: 'not-acceptable', text: 'A room is public and open, or hidden and members-only' };
	}
	const whois = fields.get(FIELD.whois);
	if (whois !== undefined && !WHOIS.includes(whois)) {
		return { condition: 'not-acceptable', text: 'Real JIDs are shown to anyone or to moderators' };
	}

	const name = fields.get(FIELD.name);
	const description = fields.get(FIELD.description);
	const password = fields.get(FIELD.password);
	const publicRoom = isPublic ?? (membersOnly === undefined ? undefined : !membersOnly);
	if (name !== undefined && name !== '') {
		change.name = name;
	}
	if (description !== undefined) {
		change.description = description;
	}
	if (publicRoom !== undefined) {
		change.public = publicRoom;
	}
	if (passwordProtected !== undefined) {
		change.passwordProtected = passwordProtected;
	}
	if (password) {
		change.password = password;
	}
	if (moderated !== undefined) {
		change.moderated = moderated;
	}
	if (whois !== undefined) {
		change.whois = whois as MucWhois;
	}
	if (persistent !== undefined) {
		change.persistent = persistent;
	}
	return { kind: 'submit', change };
}

/** The configuration form, filled with the room's current settings; the password is never sent back (R2) */
export function buildConfigForm(iq: Element, config: MucRoomConfig): Element {
	const field = (name: string, type: string, label: string, value?: string, ...children: Element[]) =>
		xml('field', { var: name, type, label }, value === undefined ? undefined : xml('value', {}, value), ...children);
	const flag = (value: boolean) => (value ? '1' : '0');
	return xml(
		'iq',
		{ type: 'result', id: iq.attrs.id, from: iq.attrs.to, to: iq.attrs.from },
		xml(
			'query',
			{ xmlns: NS_MUC_OWNER },
			xml(
				'x',
				{ xmlns: NS_DATA_FORMS, type: 'form' },
				xml('title', {}, 'Room configuration'),
				field('FORM_TYPE', 'hidden', 'Form type', NS_MUC_ROOMCONFIG),
				field(FIELD.name, 'text-single', 'Name', config.name),
				field(FIELD.description, 'text-single', 'Description', config.description),
				field(FIELD.public, 'boolean', 'Public: listed and open to anyone', flag(config.public)),
				field(FIELD.membersOnly, 'boolean', 'Members only', flag(!config.public)),
				field(FIELD.passwordProtected, 'boolean', 'Password protected', flag(config.passwordProtected)),
				field(FIELD.password, 'text-private', 'Password; leave empty to keep the current one'),
				field(FIELD.moderated, 'boolean', 'Moderated: only those given voice speak', flag(config.moderated)),
				field(
					FIELD.whois,
					'list-single',
					'Who may see real JIDs',
					config.whois,
					xml('option', { label: 'Anyone' }, xml('value', {}, 'anyone')),
					xml('option', { label: 'Moderators' }, xml('value', {}, 'moderators')),
				),
				field(FIELD.persistent, 'boolean', 'Persistent: kept when its last member leaves', flag(config.persistent)),
			),
		),
	);
}
