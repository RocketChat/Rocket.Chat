import { Abac, isClientSafeError, Message } from '@rocket.chat/core-services';
import type { XmppFormInput, XmppFormOutcome, XmppFormSubmission } from '@rocket.chat/core-services';
import { isRoomXMPPRemoteMuc } from '@rocket.chat/core-typings';
import type {
	IAbacAttributeDefinition,
	IMessage,
	IRoom,
	ISecurityLabel,
	IUser,
	IXmppForm,
	XmppMessageDecision,
} from '@rocket.chat/core-typings';
import type { Logger } from '@rocket.chat/logger';
import { Messages, Rooms, Users, XmppForms } from '@rocket.chat/models';
import { Random } from '@rocket.chat/random';
import { parse as parseXml } from 'ltx';
import type Element from 'ltx/lib/Element';

import type { XMPPServer } from '../XMPPServer';
import {
	SITREP_TEST_FORM,
	formAttachmentOf,
	formNameOf,
	formTemplateOf,
	formTypeOf,
	normalizeDefinition,
	problemOfDefinition,
	slugOfName,
} from './helpers/formDefinition';
import { domainOfJid, toBareJid } from './helpers/jid';
import { isDomainAllowed } from '../jid/normalize';
import type { FormPublishOutcome, FormSubscribeOutcome, PubSubForm, PubSubFormItem, PubSubFormItemsPage } from '../pubsub/forms';
import { buildSubmittedForm, checkSubmission } from '../pubsub/template';
import type { SubmittedField } from '../pubsub/template';

/** The most remote entities one form notifies (fmn-spiral-6 pubsub-forms R4) */
export const FORM_SUBSCRIPTIONS_MAX = 500;

/** How many pages of completed forms one retrieval reads at most while leaving out those the requester is not cleared for (R8) */
const MAX_FILTERED_READS = 5;

const ROOM_PROJECTION = { _id: 1, t: 1, name: 1, abacAttributes: 1, encrypted: 1, xmppFederation: 1 } as const;

type FormRoom = Pick<IRoom, '_id' | 't' | 'name' | 'abacAttributes' | 'encrypted' | 'xmppFederation'>;

export type PubSubFormsDeps = {
	server: () => XMPPServer | undefined;
	/** The XMPP domain forms are published under, once one is set */
	domain: () => string | undefined;
	/** The domains federation is limited to; empty allows any */
	allowList: () => string[];
	securityLabelsOn: () => boolean;
	/** Whether a clearance is recorded for the domain (security-labels R5) */
	hasClearance: (domain: string) => Promise<boolean>;
	clearanceOf: (domain: string) => Promise<IAbacAttributeDefinition[] | undefined>;
	/** Whether the server of a remote user is cleared for the room's attributes (security-labels R14) */
	admittedByClearance: (room: Pick<IRoom, '_id' | 'name' | 'abacAttributes'>, jid: string) => Promise<boolean>;
	/** The label a remote server's message into the room is accepted with, or its refusal (security-labels R7, R8) */
	decideLabel: (rid: string, peerDomain: string, securityLabels: Element[]) => Promise<XmppMessageDecision>;
	/** The record of the remote user a JID names */
	remoteUser: (jid: string) => Promise<IUser>;
	logger: Pick<Logger, 'warn' | 'error'>;
};

const refuse = (reason: Extract<XmppFormOutcome, { ok: false }>['reason'], detail?: string, field?: string) =>
	({ ok: false, reason, ...(detail && { detail }), ...(field && { field }) }) as const;

/** Forms over pub-sub: what administrators publish, what remote entities may see, read, subscribe to and submit (fmn-spiral-6 pubsub-forms) */
export class PubSubForms {
	constructor(private readonly deps: PubSubFormsDeps) {}

	// --- Administration (R11, R12) ---

	/** Publishes a form, or edits one under a new template version (R11) */
	async save(actor: IXmppForm['updatedBy'], input: XmppFormInput, formId?: string): Promise<XmppFormOutcome> {
		const existing = formId ? await XmppForms.findOneById(formId) : undefined;
		if (formId && !existing) {
			return refuse('not-found');
		}
		// A form's nodes are named after its slug, so it never changes once published
		const definition = normalizeDefinition({ ...input, slug: existing?.slug ?? input.slug });
		const problem = problemOfDefinition(definition);
		if (problem) {
			return refuse(problem.reason, problem.detail, problem.field);
		}
		if (!(await this.isFormRoom(definition.rid))) {
			return refuse('invalid-room');
		}
		if (existing) {
			const updated = await XmppForms.updateDefinitionById(existing._id, definition, actor);
			return updated ? { ok: true, form: updated } : refuse('not-found');
		}
		if (await XmppForms.findOneBySlug(definition.slug, { projection: { _id: 1 } })) {
			return refuse('slug-taken');
		}
		const form: Omit<IXmppForm, '_id' | '_updatedAt'> = {
			...definition,
			version: 1,
			subscriptions: [],
			createdAt: new Date(),
			createdBy: actor,
			updatedBy: actor,
		};
		try {
			const { insertedId } = await XmppForms.insertOne(form);
			const created = await XmppForms.findOneById(insertedId);
			return created ? { ok: true, form: created } : refuse('not-found');
		} catch (err) {
			// Two administrators published the same slug at once
			if ((err as { code?: number }).code === 11000) {
				return refuse('slug-taken');
			}
			throw err;
		}
	}

	/** Publishes the SITREP-style test form into a room (R12) */
	async importTestForm(actor: IXmppForm['updatedBy'], rid: string): Promise<XmppFormOutcome> {
		return this.save(actor, { ...SITREP_TEST_FORM, rid });
	}

	/** Retracts a form: its nodes go and its subscribers are told; its room and the completed forms in it stay (R11) */
	async retract(formId: string): Promise<boolean> {
		const form = await XmppForms.findOneById<Pick<IXmppForm, '_id' | 'slug' | 'subscriptions'>>(formId, {
			projection: { _id: 1, slug: 1, subscriptions: 1 },
		});
		if (!form) {
			return false;
		}
		await XmppForms.removeFormById(form._id);
		const server = this.deps.server();
		const domain = this.deps.domain();
		if (server?.isRunning && domain && form.subscriptions.length) {
			await server.notifyFormDeleted({ name: formNameOf(domain, form.slug), subscribers: form.subscriptions.map(({ jid }) => jid) });
		}
		return true;
	}

	/** Whether completed forms may land in the room: a channel or private group of this server, not encrypted (D7) */
	private async isFormRoom(rid: string): Promise<boolean> {
		const room = await Rooms.findOneById<FormRoom>(rid, { projection: ROOM_PROJECTION });
		return !!room && (room.t === 'c' || room.t === 'p') && !room.encrypted && !isRoomXMPPRemoteMuc(room);
	}

	// --- Who sees what (R10) ---

	/**
	 * Whether the requester's domain sees and uses a form: federation allows it and, while labels are on, it holds a
	 * clearance that satisfies the form room's attributes (R10).
	 */
	private async isVisible(room: FormRoom | null, requesterJid: string): Promise<boolean> {
		const domain = domainOfJid(requesterJid);
		if (!room || !domain || !isDomainAllowed(domain, this.deps.allowList())) {
			return false;
		}
		if (!this.deps.securityLabelsOn()) {
			return true;
		}
		if (!(await this.deps.hasClearance(domain))) {
			return false;
		}
		if (!room.abacAttributes?.length) {
			return true;
		}
		// A room's attributes are decided for a user, so a request from a bare domain sees no such room
		const bareJid = toBareJid(requesterJid);
		return bareJid.includes('@') && this.deps.admittedByClearance(room, bareJid);
	}

	/** The form a pub-sub name names, with its room, when the requester's domain may see it (R10) */
	private async visibleForm(name: string, requesterJid: string): Promise<{ form: IXmppForm; room: FormRoom; domain: string } | undefined> {
		const domain = this.deps.domain();
		const slug = domain && slugOfName(domain, name);
		const form = slug ? await XmppForms.findOneBySlug(slug) : null;
		const room = form && (await Rooms.findOneById<FormRoom>(form.rid, { projection: ROOM_PROJECTION }));
		return domain && form && room && (await this.isVisible(room, requesterJid)) ? { form, room, domain } : undefined;
	}

	private static toPubSubForm(form: IXmppForm, domain: string): PubSubForm {
		return { name: formNameOf(domain, form.slug), version: String(form.version), template: formTemplateOf(form, domain) };
	}

	/** The forms the requester's domain may see (R2, R10) */
	async listForms({ requesterJid }: { requesterJid: string }): Promise<PubSubForm[]> {
		const domain = this.deps.domain();
		if (!domain) {
			return [];
		}
		const forms = await XmppForms.findAllByTitle().toArray();
		const rooms = new Map(
			(
				await Rooms.findByIds(
					forms.map(({ rid }) => rid),
					{ projection: ROOM_PROJECTION },
				).toArray()
			).map((room) => [room._id, room]),
		);
		const visible: PubSubForm[] = [];
		for (const form of forms) {
			if (await this.isVisible(rooms.get(form.rid) ?? null, requesterJid)) {
				visible.push(PubSubForms.toPubSubForm(form, domain));
			}
		}
		return visible;
	}

	async findForm({ name, requesterJid }: { name: string; requesterJid: string }): Promise<PubSubForm | undefined> {
		const found = await this.visibleForm(name, requesterJid);
		return found && PubSubForms.toPubSubForm(found.form, found.domain);
	}

	// --- Completed forms (R4 to R9) ---

	/** A completed form as its submitted node gives it: the form as it was sent, and the label it was stored with */
	private async itemOf(message: Pick<IMessage, '_id' | 'xmppForm' | 'securityLabel'>, domain: string): Promise<PubSubFormItem | undefined> {
		if (!message.xmppForm) {
			return undefined;
		}
		const payload = buildSubmittedForm(formTypeOf(domain, message.xmppForm.slug), message.xmppForm.fields);
		if (!message.securityLabel || !this.deps.securityLabelsOn()) {
			return { id: message._id, payload };
		}
		const encoded = await Abac.encodeXmppLabel(message.securityLabel).catch(() => undefined);
		// A label that cannot be written must not leave as an unlabelled item (security-labels R11)
		return encoded ? { id: message._id, payload, securityLabel: parseXml(encoded) } : undefined;
	}

	/** The domains among `domains` cleared for an item's label; every one for an unlabelled item (R8, security-labels R10) */
	private async clearedFor(item: PubSubFormItem, domains: string[]): Promise<Set<string>> {
		if (!item.securityLabel) {
			return new Set(domains);
		}
		const label = item.securityLabel.toString();
		const peers = await Promise.all(domains.map(async (domain) => ({ domain, abacAttributes: await this.deps.clearanceOf(domain) })));
		return new Set(await Abac.permittedXmppPeers({ label, peers }).catch((): string[] => []));
	}

	/** Completed forms of a form, newest first, leaving out those the requester's domain is not cleared for (R4, R8) */
	async formItems({
		name,
		requesterJid,
		ids,
		before,
		max,
	}: {
		name: string;
		requesterJid: string;
		ids?: string[];
		before?: string;
		max: number;
	}): Promise<PubSubFormItemsPage> {
		const found = await this.visibleForm(name, requesterJid);
		if (!found) {
			return { forbidden: true };
		}
		const { form, domain } = found;
		const requesterDomain = domainOfJid(requesterJid);
		const projection = { _id: 1, ts: 1, xmppForm: 1, securityLabel: 1 } as const;
		const readable = async (messages: IMessage[]): Promise<PubSubFormItem[]> => {
			const items: PubSubFormItem[] = [];
			for (const message of messages) {
				const item = await this.itemOf(message, domain);
				if (item && (await this.clearedFor(item, [requesterDomain])).has(requesterDomain)) {
					items.push(item);
				}
			}
			return items;
		};

		if (ids?.length) {
			const messages = await Messages.findXmppFormItemsByIds(form.rid, form._id, ids, { projection }).toArray();
			return { items: (await readable(messages)).slice(0, max), complete: true };
		}

		let cursor = before ? await Messages.findOneById<Pick<IMessage, '_id' | 'ts' | 'xmppForm'>>(before, { projection }) : undefined;
		if (before && cursor?.xmppForm?.formId !== form._id) {
			return { items: [], complete: true };
		}
		const items: PubSubFormItem[] = [];
		for (let read = 0; read < MAX_FILTERED_READS && items.length < max; read++) {
			const page = await Messages.findXmppFormItemsPage(
				form.rid,
				form._id,
				{ ...(cursor && { before: cursor }), limit: max },
				{ projection },
			).toArray();
			items.push(...(await readable(page)));
			if (page.length < max) {
				return { items: items.slice(0, max), complete: true };
			}
			cursor = page[page.length - 1];
		}
		return { items: items.slice(0, max), complete: false };
	}

	/** Stores a completed form as a message of the form's room, authored by its submitter and labelled as decided (R7) */
	private async store(
		form: IXmppForm,
		room: FormRoom,
		author: IUser,
		fields: SubmittedField[],
		securityLabel?: ISecurityLabel,
	): Promise<IMessage> {
		const message: Partial<IMessage> = {
			rid: room._id,
			msg: '',
			attachments: [formAttachmentOf(form, fields)],
			xmppForm: { formId: form._id, slug: form.slug, title: form.title, version: form.version, fields },
			...(securityLabel && { securityLabel }),
		};
		return Message.sendMessageWithValidation(author, message, room);
	}

	/** Tells each subscriber whose domain is cleared for its label of a new completed form (R8) */
	private async notify(form: IXmppForm, message: Pick<IMessage, '_id' | 'xmppForm' | 'securityLabel'>, domain: string): Promise<void> {
		const server = this.deps.server();
		const current = await XmppForms.findOneById<Pick<IXmppForm, 'subscriptions'>>(form._id, { projection: { subscriptions: 1 } });
		if (!server?.isRunning || !current?.subscriptions.length) {
			return;
		}
		const item = await this.itemOf(message, domain);
		if (!item) {
			return;
		}
		const allowList = this.deps.allowList();
		const domains = [...new Set(current.subscriptions.map(({ bareJid }) => domainOfJid(bareJid)))].filter((peer) =>
			isDomainAllowed(peer, allowList),
		);
		const cleared = await this.clearedFor(item, domains);
		await server.notifyFormItem({
			name: formNameOf(domain, form.slug),
			item,
			subscribers: current.subscriptions.filter(({ bareJid }) => cleared.has(domainOfJid(bareJid))).map(({ jid }) => jid),
		});
	}

	/** Decides, stores and notifies a completed form a remote entity published (R6 to R8) */
	async publishForm({
		name,
		requesterJid,
		fields,
		securityLabels,
	}: {
		name: string;
		requesterJid: string;
		fields: SubmittedField[];
		securityLabels: Element[];
	}): Promise<FormPublishOutcome> {
		const found = await this.visibleForm(name, requesterJid);
		if (!found || !toBareJid(requesterJid).includes('@')) {
			return { ok: false, condition: 'forbidden' };
		}
		const { form, room, domain } = found;
		const decision: XmppMessageDecision = this.deps.securityLabelsOn()
			? await this.deps.decideLabel(room._id, domainOfJid(requesterJid), securityLabels)
			: { accept: true };
		if (!decision.accept) {
			return { ok: false, condition: decision.condition };
		}
		const author = await this.deps.remoteUser(requesterJid);
		let message: IMessage;
		try {
			message = await this.store(form, room, author, fields, decision.label);
		} catch (err) {
			// Stored messages are decided again; a refusal there is the room's
			if (isClientSafeError(err)) {
				this.deps.logger.warn({ msg: 'A completed form was refused as it was stored', form: form._id, err });
				return { ok: false, condition: 'policy-violation' };
			}
			throw err;
		}
		await this.notify(form, message, domain).catch((err) =>
			this.deps.logger.error({ msg: 'Failed to notify the subscribers of a form', err }),
		);
		return { ok: true, id: message._id };
	}

	/** Fills in a form from its room as a user of this server, under the rules a remote submission follows (R9) */
	async submitFromRoom(
		userId: string,
		formId: string,
		values: Record<string, string[]>,
		securityLabel?: ISecurityLabel,
	): Promise<XmppFormSubmission> {
		const domain = this.deps.domain();
		const form = await XmppForms.findOneById(formId);
		const room = form && (await Rooms.findOneById<FormRoom>(form.rid, { projection: ROOM_PROJECTION }));
		const author = await Users.findOneById(userId);
		if (!domain || !form || !room || !author) {
			return refuse('not-found');
		}
		const template = formTemplateOf(form, domain);
		const checked = checkSubmission(template, {
			type: 'submit',
			formType: template.formType,
			fields: Object.entries(values).map(([name, given]) => ({ var: name, type: 'text-single', required: false, values: given })),
			reported: [],
			items: [],
		});
		if (!checked.ok) {
			return refuse('invalid-form', checked.reason);
		}
		let message: IMessage;
		try {
			message = await this.store(form, room, author, checked.fields, securityLabel);
		} catch (err) {
			// The label the user chose, or the room's default, is refused as for any message (R6)
			if (isClientSafeError(err)) {
				return refuse('refused', String(err.error));
			}
			throw err;
		}
		await this.notify(form, message, domain).catch((err) =>
			this.deps.logger.error({ msg: 'Failed to notify the subscribers of a form', err }),
		);
		return { ok: true, mid: message._id };
	}

	// --- Subscriptions (R4) ---

	async subscribe({ name, requesterJid, jid }: { name: string; requesterJid: string; jid: string }): Promise<FormSubscribeOutcome> {
		const found = await this.visibleForm(name, requesterJid);
		if (!found) {
			return { ok: false, reason: 'forbidden' };
		}
		const held = found.form.subscriptions.find((subscription) => subscription.jid === jid);
		if (held) {
			return { ok: true, subid: held.subid };
		}
		const subid = Random.id();
		const { modifiedCount } = await XmppForms.addSubscriptionById(
			found.form._id,
			{ jid, bareJid: toBareJid(jid), subid, ts: new Date() },
			FORM_SUBSCRIPTIONS_MAX,
		);
		return modifiedCount ? { ok: true, subid } : { ok: false, reason: 'limit' };
	}

	/** Removes a subscription, whether or not the requester may still see the form */
	async unsubscribe({ name, jid, subid }: { name: string; jid: string; subid?: string }): Promise<boolean> {
		const domain = this.deps.domain();
		const slug = domain && slugOfName(domain, name);
		const form = slug ? await XmppForms.findOneBySlug<Pick<IXmppForm, '_id'>>(slug, { projection: { _id: 1 } }) : null;
		if (!form) {
			return false;
		}
		const { modifiedCount } = await XmppForms.removeSubscriptionById(form._id, jid, subid);
		return modifiedCount > 0;
	}

	async subscriptions({
		requesterJid,
		name,
	}: {
		requesterJid: string;
		name?: string;
	}): Promise<Array<{ name: string; jid: string; subid: string }>> {
		const domain = this.deps.domain();
		if (!domain) {
			return [];
		}
		const bareJid = toBareJid(requesterJid);
		const forms = await XmppForms.findBySubscriberBareJid<Pick<IXmppForm, 'slug' | 'subscriptions'>>(bareJid, {
			projection: { slug: 1, subscriptions: 1 },
		}).toArray();
		return forms
			.filter((form) => name === undefined || formNameOf(domain, form.slug) === name)
			.flatMap((form) =>
				form.subscriptions
					.filter((subscription) => subscription.bareJid === bareJid)
					.map(({ jid, subid }) => ({ name: formNameOf(domain, form.slug), jid, subid })),
			);
	}
}
