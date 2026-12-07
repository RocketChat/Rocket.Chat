import type Element from 'ltx/lib/Element';

import { buildTemplateForm, carriesMedia, checkSubmission } from './template';
import type { FormTemplate, SubmittedField } from './template';
import type { ResolvedXMPPServerConfig } from '../config';
import type { IqRegistry } from '../iq/IqRegistry';
import { xml } from '../xml/build';
import { parseDataForm } from '../xml/dataForm';
import { buildStanzaError } from '../xml/errors';
import type { StanzaErrorType } from '../xml/errors';
import {
	NS_DATA_FORMS,
	NS_DISCO_INFO,
	NS_DISCO_ITEMS,
	NS_FDP,
	NS_PUBSUB,
	NS_PUBSUB_ERRORS,
	NS_PUBSUB_EVENT,
	NS_PUBSUB_OWNER,
	NS_RSM,
	NS_SEC_LABEL,
	NS_SEC_LABEL_CATALOG,
	NS_STANAG_4778_XMPP,
	NS_XDATA_LAYOUT,
	NS_XDATA_VALIDATE,
} from '../xml/namespaces';
import { parseSecurityLabel, securityLabelChildren } from '../xml/securityLabel';

/** The node prefixes of a form's template and of its completed forms (XEP-0346 section 4) */
export const TEMPLATE_NODE_PREFIX = 'fdp/template/';
export const SUBMITTED_NODE_PREFIX = 'fdp/submitted/';

/** The most completed forms one retrieval returns, and how many it returns when the requester names no number (R4) */
export const FORM_ITEMS_MAX = 50;
export const FORM_ITEMS_DEFAULT = 20;

/** The XEP-0060 features the service answers (fmn-spiral-6 pubsub-forms R1); getting pending subscriptions is not one */
export const PUBSUB_FEATURES = ['publish', 'retrieve-items', 'retrieve-subscriptions', 'subscribe', 'persistent-items'].map(
	(feature) => `${NS_PUBSUB}#${feature}`,
);

/** A form as the service publishes it: `name` is what follows the node prefixes, `version` the id of its template item */
export type PubSubForm = { name: string; version: string; template: FormTemplate };

/** An item of a submitted node: a completed form, with the label it was accepted with */
export type PubSubFormItem = { id: string; payload: Element; securityLabel?: Element };

/** A page of completed forms, newest first; `forbidden` when the requester may not read them */
export type PubSubFormItemsPage = { forbidden: true } | { forbidden?: false; items: PubSubFormItem[]; complete: boolean };

/** What became of a completed form: stored under `id`, or refused with the stanza error the publisher is answered with (R6) */
export type FormPublishOutcome = { ok: true; id: string } | { ok: false; condition: 'policy-violation' | 'not-acceptable' | 'forbidden' };

export type FormSubscribeOutcome = { ok: true; subid: string } | { ok: false; reason: 'forbidden' | 'limit' };

/** What the integration layer decides for the pub-sub service (fmn-spiral-6 pubsub-forms R2 to R10) */
export type PubSubFormDelegates = {
	/** The forms the requester's domain may see (R2, R10) */
	listForms?: (params: { requesterJid: string }) => Promise<PubSubForm[]>;
	/** The form `name` names when the requester's domain may see it (R10) */
	findForm?: (params: { name: string; requesterJid: string }) => Promise<PubSubForm | undefined>;
	/** Completed forms of a form the requester may read: those `ids` names, or a page older than `before` (R4, R8) */
	formItems?: (params: {
		name: string;
		requesterJid: string;
		ids?: string[];
		before?: string;
		max: number;
	}) => Promise<PubSubFormItemsPage>;
	/** Decides, stores and notifies a completed form that passed validation (R6 to R8) */
	publishForm?: (params: {
		name: string;
		requesterJid: string;
		fields: SubmittedField[];
		securityLabels: Element[];
	}) => Promise<FormPublishOutcome>;
	subscribeForm?: (params: { name: string; requesterJid: string; jid: string }) => Promise<FormSubscribeOutcome>;
	/** Whether a subscription of `jid` was removed */
	unsubscribeForm?: (params: { name: string; requesterJid: string; jid: string; subid?: string }) => Promise<boolean>;
	/** The subscriptions the requester's bare JID holds, to one form when `name` is given (XEP-0060 section 5.6) */
	formSubscriptions?: (params: { requesterJid: string; name?: string }) => Promise<Array<{ name: string; jid: string; subid: string }>>;
};

/** Which node of which form a node id names */
export function parseFormNode(node: string | undefined): { kind: 'template' | 'submitted'; name: string } | undefined {
	for (const [prefix, kind] of [
		[TEMPLATE_NODE_PREFIX, 'template'],
		[SUBMITTED_NODE_PREFIX, 'submitted'],
	] as const) {
		if (node?.startsWith(prefix) && node.length > prefix.length) {
			return { kind, name: node.slice(prefix.length) };
		}
	}
	return undefined;
}

const bareOf = (jid: string): string => jid.split('/')[0];

const resultFor = (iq: Element, ...children: Element[]): Element =>
	xml('iq', { from: iq.attrs.to, to: iq.attrs.from, id: iq.attrs.id, type: 'result' }, ...children);

/** A stanza error with the XEP-0060 condition that says why, as section 7 and 6 of it name them */
export function buildPubSubError(
	iq: Element,
	condition: string,
	type: StanzaErrorType,
	pubsubCondition?: string,
	attrs: Record<string, string> = {},
	text?: string,
): Element {
	const reply = buildStanzaError(iq, condition, type, text);
	if (pubsubCondition) {
		reply.getChild('error')?.cnode(xml(pubsubCondition, { xmlns: NS_PUBSUB_ERRORS, ...attrs }));
	}
	return reply;
}

const unsupported = (iq: Element, feature: string): Element =>
	buildPubSubError(iq, 'feature-not-implemented', 'cancel', 'unsupported', { feature });

/** An item of a node as it travels: its payload first, then its label in both forms (security-labels R22) */
const itemElement = (item: PubSubFormItem): Element =>
	xml('item', { id: item.id }, item.payload, ...(securityLabelChildren(item.securityLabel) ?? []));

/** The notification of one new completed form to one subscriber, labelled as the form is (XEP-0060 section 7.1.2, R8) */
export function buildItemNotification(params: { from: string; to: string; node: string; item: PubSubFormItem; id?: string }): Element {
	return xml(
		'message',
		{ from: params.from, to: params.to, id: params.id },
		xml('event', { xmlns: NS_PUBSUB_EVENT }, xml('items', { node: params.node }, xml('item', { id: params.item.id }, params.item.payload))),
		securityLabelChildren(params.item.securityLabel),
	);
}

/** The notification that a node is gone, as a retracted form's subscribers receive it (XEP-0060 section 8.4.1, R11) */
export function buildNodeDeletedNotification(params: { from: string; to: string; node: string; id?: string }): Element {
	return xml(
		'message',
		{ from: params.from, to: params.to, id: params.id },
		xml('event', { xmlns: NS_PUBSUB_EVENT }, xml('delete', { node: params.node })),
	);
}

/** Whether an element is a label in either form rather than an item's payload */
const isLabel = (element: Element): boolean => element.is('securitylabel', NS_SEC_LABEL) || element.is('BindingData', NS_STANAG_4778_XMPP);

/** The labels a completed form was published with: in its item beside the form, else in the publish request (security-labels R22) */
function publishedLabels(publish: Element, item: Element): Element[] {
	return parseSecurityLabel(item)?.all ?? parseSecurityLabel(publish)?.all ?? [];
}

/** The service's own description: a pub-sub service carrying XEP-0346 forms (R1) */
function buildServiceInfo(config: ResolvedXMPPServerConfig): Element {
	return xml(
		'query',
		{ xmlns: NS_DISCO_INFO },
		xml('identity', { category: 'pubsub', type: 'service', name: 'Rocket.Chat Forms' }),
		xml('identity', { category: 'pubsub', type: NS_FDP }),
		...[
			NS_DISCO_INFO,
			NS_DISCO_ITEMS,
			NS_PUBSUB,
			...PUBSUB_FEATURES,
			NS_RSM,
			NS_DATA_FORMS,
			NS_XDATA_VALIDATE,
			NS_XDATA_LAYOUT,
			...(config.securityLabelsOn() ? [NS_SEC_LABEL, NS_SEC_LABEL_CATALOG] : []),
		].map((feature) => xml('feature', { var: feature })),
	);
}

/** A node's description: a leaf holding a form's template or its completed forms (XEP-0060 section 5.4) */
function buildNodeInfo(node: string, kind: 'template' | 'submitted', form: PubSubForm): Element {
	return xml(
		'query',
		{ xmlns: NS_DISCO_INFO, node },
		xml('identity', { category: 'pubsub', type: 'leaf' }),
		xml('feature', { var: NS_PUBSUB }),
		xml(
			'x',
			{ xmlns: NS_DATA_FORMS, type: 'result' },
			xml('field', { var: 'FORM_TYPE', type: 'hidden' }, xml('value', {}, `${NS_PUBSUB}#meta-data`)),
			xml('field', { var: 'pubsub#title', type: 'text-single' }, xml('value', {}, form.template.title)),
			form.template.description
				? xml('field', { var: 'pubsub#description', type: 'text-single' }, xml('value', {}, form.template.description))
				: undefined,
			xml('field', { var: 'pubsub#type', type: 'text-single' }, xml('value', {}, NS_DATA_FORMS)),
			xml('field', { var: 'pubsub#max_items', type: 'text-single' }, xml('value', {}, kind === 'template' ? '1' : 'max')),
		),
	);
}

/**
 * Answers the requests addressed to the forms service, `pubsub.<domain>`, while forms are on (fmn-spiral-6 pubsub-forms
 * R1 to R4); the router answers every request to it while they are off.
 */
export function registerFormsService(registry: IqRegistry, config: ResolvedXMPPServerConfig): void {
	const { delegates } = config;
	const forService = (iq: Element): boolean => iq.attrs.to === config.pubsubDomain && config.formsOn() && !!iq.attrs.from;

	const findForm = async (name: string, iq: Element): Promise<PubSubForm | undefined> =>
		delegates.findForm?.({ name, requesterJid: iq.attrs.from });

	registry.register('get', 'query', NS_DISCO_INFO, async (iq) => {
		if (!forService(iq)) {
			return undefined;
		}
		const { node } = iq.getChild('query', NS_DISCO_INFO)?.attrs ?? {};
		if (node === undefined) {
			return resultFor(iq, buildServiceInfo(config));
		}
		const parsed = parseFormNode(node);
		const form = parsed && (await findForm(parsed.name, iq));
		return parsed && form ? resultFor(iq, buildNodeInfo(node, parsed.kind, form)) : buildStanzaError(iq, 'item-not-found', 'cancel');
	});

	registry.register('get', 'query', NS_DISCO_ITEMS, async (iq) => {
		if (!forService(iq)) {
			return undefined;
		}
		const { node } = iq.getChild('query', NS_DISCO_ITEMS)?.attrs ?? {};
		if (node === undefined) {
			const forms = (await delegates.listForms?.({ requesterJid: iq.attrs.from })) ?? [];
			return resultFor(
				iq,
				xml(
					'query',
					{ xmlns: NS_DISCO_ITEMS },
					...forms.map((form) =>
						xml('item', { jid: config.pubsubDomain, node: `${TEMPLATE_NODE_PREFIX}${form.name}`, name: form.template.title }),
					),
				),
			);
		}
		const parsed = parseFormNode(node);
		const form = parsed && (await findForm(parsed.name, iq));
		if (!parsed || !form) {
			return buildStanzaError(iq, 'item-not-found', 'cancel');
		}
		return resultFor(
			iq,
			xml(
				'query',
				{ xmlns: NS_DISCO_ITEMS, node },
				parsed.kind === 'template' ? xml('item', { jid: config.pubsubDomain, name: form.version }) : undefined,
			),
		);
	});

	registry.register('get', 'pubsub', NS_PUBSUB, (iq) => (forService(iq) ? answerGet(iq) : undefined));
	registry.register('set', 'pubsub', NS_PUBSUB, (iq) => (forService(iq) ? answerSet(iq) : undefined));
	// Only administrators manage forms, from Rocket.Chat (R3)
	for (const type of ['get', 'set'] as const) {
		registry.register(type, 'pubsub', NS_PUBSUB_OWNER, (iq) => (forService(iq) ? buildStanzaError(iq, 'forbidden', 'auth') : undefined));
	}

	async function answerGet(iq: Element): Promise<Element> {
		const pubsub = iq.getChild('pubsub', NS_PUBSUB) as Element;
		const [action] = pubsub.getChildElements().filter((child) => child.name !== 'set');
		switch (action?.name) {
			case 'items':
				return answerItems(iq, pubsub, action);
			case 'subscriptions':
				return answerSubscriptions(iq, action);
			case 'affiliations':
				return unsupported(iq, 'retrieve-affiliations');
			case 'options':
			case 'default':
				return unsupported(iq, 'subscription-options');
			default:
				return buildStanzaError(iq, 'bad-request', 'modify');
		}
	}

	async function answerSet(iq: Element): Promise<Element> {
		const pubsub = iq.getChild('pubsub', NS_PUBSUB) as Element;
		const actions = pubsub.getChildElements().filter((child) => child.getNS() === NS_PUBSUB);
		const action = actions.find((child) => child.name !== 'publish-options' && child.name !== 'options');
		switch (action?.name) {
			case 'publish':
				return actions.some((child) => child.name === 'publish-options') ? unsupported(iq, 'publish-options') : answerPublish(iq, action);
			case 'subscribe':
				return answerSubscribe(iq, action);
			case 'unsubscribe':
				return answerUnsubscribe(iq, action);
			case 'create':
			case 'configure':
			case 'retract':
				return buildStanzaError(iq, 'forbidden', 'auth');
			default:
				return buildStanzaError(iq, 'bad-request', 'modify');
		}
	}

	/** The form and node a request names, or the error that answers it */
	async function targetOf(iq: Element, action: Element): Promise<{ kind: 'template' | 'submitted'; form: PubSubForm } | Element> {
		const { node } = action.attrs;
		if (!node) {
			return buildPubSubError(iq, 'bad-request', 'modify', 'nodeid-required');
		}
		const parsed = parseFormNode(node);
		const form = parsed && (await findForm(parsed.name, iq));
		return parsed && form ? { kind: parsed.kind, form } : buildStanzaError(iq, 'item-not-found', 'cancel');
	}

	/** A form's template item, or a page of its completed forms (R4, R8; XEP-0060 section 6.5, XEP-0059) */
	async function answerItems(iq: Element, pubsub: Element, items: Element): Promise<Element> {
		const target = await targetOf(iq, items);
		if ('name' in target) {
			return target;
		}
		const { node } = items.attrs;
		if (target.kind === 'template') {
			const template: PubSubFormItem = { id: target.form.version, payload: buildTemplateForm(target.form.template) };
			return resultFor(iq, xml('pubsub', { xmlns: NS_PUBSUB }, xml('items', { node }, itemElement(template))));
		}
		const set = pubsub.getChild('set', NS_RSM);
		const asked = Number(set?.getChildText('max') ?? items.attrs.max_items ?? FORM_ITEMS_DEFAULT);
		const max = Number.isInteger(asked) && asked > 0 ? Math.min(asked, FORM_ITEMS_MAX) : FORM_ITEMS_DEFAULT;
		const ids = items
			.getChildren('item')
			.map((item) => item.attrs.id)
			.filter(Boolean);
		const page = await delegates.formItems?.({
			name: target.form.name,
			requesterJid: iq.attrs.from,
			...(ids.length ? { ids } : {}),
			...(set?.getChildText('after') && { before: set.getChildText('after') as string }),
			max,
		});
		if (!page || page.forbidden) {
			return buildStanzaError(iq, 'forbidden', 'auth');
		}
		const first = page.items[0];
		const last = page.items.at(-1);
		return resultFor(
			iq,
			xml(
				'pubsub',
				{ xmlns: NS_PUBSUB },
				xml('items', { node }, ...page.items.map(itemElement)),
				set && first && last ? xml('set', { xmlns: NS_RSM }, xml('first', {}, first.id), xml('last', {}, last.id)) : undefined,
			),
		);
	}

	/** Stores one completed form that passes the template's rules (R5) and its room's labels (R6) */
	async function answerPublish(iq: Element, publish: Element): Promise<Element> {
		const target = await targetOf(iq, publish);
		if ('name' in target) {
			return target;
		}
		// Templates change only from Rocket.Chat (R3)
		if (target.kind === 'template') {
			return buildStanzaError(iq, 'forbidden', 'auth');
		}
		const items = publish.getChildren('item');
		if (items.length !== 1) {
			return buildPubSubError(iq, 'bad-request', 'modify', items.length ? 'invalid-payload' : 'item-required');
		}
		const [item] = items;
		const payloads = item.getChildElements().filter((child) => !isLabel(child));
		const form = payloads.length === 1 ? parseDataForm(item) : undefined;
		if (!form || payloads[0].getNS() !== NS_DATA_FORMS) {
			return buildPubSubError(iq, 'bad-request', 'modify', 'invalid-payload');
		}
		if (carriesMedia(payloads[0])) {
			return buildPubSubError(iq, 'bad-request', 'modify', 'invalid-payload', {}, 'Forms carry no files');
		}
		const checked = checkSubmission(target.form.template, form);
		if (!checked.ok) {
			return buildPubSubError(iq, 'bad-request', 'modify', 'invalid-payload', {}, checked.reason);
		}
		const outcome = await delegates.publishForm?.({
			name: target.form.name,
			requesterJid: iq.attrs.from,
			fields: checked.fields,
			securityLabels: publishedLabels(publish, item),
		});
		if (!outcome) {
			return buildStanzaError(iq, 'service-unavailable', 'cancel');
		}
		if (!outcome.ok) {
			return buildStanzaError(iq, outcome.condition, outcome.condition === 'forbidden' ? 'auth' : 'modify');
		}
		return resultFor(
			iq,
			xml('pubsub', { xmlns: NS_PUBSUB }, xml('publish', { node: publish.attrs.node }, xml('item', { id: outcome.id }))),
		);
	}

	/** The JID a (un)subscribe request names, or the error that answers it: only one's own bare JID may be subscribed (XEP-0060 section 6.1.3.1) */
	function subscriberOf(iq: Element, action: Element): string | Element {
		const { jid } = action.attrs;
		if (!jid) {
			return buildPubSubError(iq, 'bad-request', 'modify', 'jid-required');
		}
		return bareOf(jid) === bareOf(iq.attrs.from) ? jid : buildPubSubError(iq, 'bad-request', 'modify', 'invalid-jid');
	}

	async function answerSubscribe(iq: Element, subscribe: Element): Promise<Element> {
		const target = await targetOf(iq, subscribe);
		if ('name' in target) {
			return target;
		}
		const jid = subscriberOf(iq, subscribe);
		if (typeof jid !== 'string') {
			return jid;
		}
		// Only completed forms are notified; a template changes only with a new version an administrator publishes
		if (target.kind === 'template') {
			return buildStanzaError(iq, 'forbidden', 'auth');
		}
		const outcome = await delegates.subscribeForm?.({ name: target.form.name, requesterJid: iq.attrs.from, jid });
		if (!outcome?.ok) {
			return outcome?.reason === 'limit' ? buildStanzaError(iq, 'resource-constraint', 'wait') : buildStanzaError(iq, 'forbidden', 'auth');
		}
		return resultFor(
			iq,
			xml(
				'pubsub',
				{ xmlns: NS_PUBSUB },
				xml('subscription', { node: subscribe.attrs.node, jid, subid: outcome.subid, subscription: 'subscribed' }),
			),
		);
	}

	async function answerUnsubscribe(iq: Element, unsubscribe: Element): Promise<Element> {
		const target = await targetOf(iq, unsubscribe);
		if ('name' in target) {
			return target;
		}
		const jid = subscriberOf(iq, unsubscribe);
		if (typeof jid !== 'string') {
			return jid;
		}
		const removed = await delegates.unsubscribeForm?.({
			name: target.form.name,
			requesterJid: iq.attrs.from,
			jid,
			subid: unsubscribe.attrs.subid,
		});
		return removed ? resultFor(iq) : buildPubSubError(iq, 'unexpected-request', 'cancel', 'not-subscribed');
	}

	/** The subscriptions the requester holds, to every form or to the one its node names (XEP-0060 section 5.6) */
	async function answerSubscriptions(iq: Element, subscriptions: Element): Promise<Element> {
		const { node } = subscriptions.attrs;
		const parsed = node === undefined ? undefined : parseFormNode(node);
		if (node !== undefined && !parsed) {
			return buildStanzaError(iq, 'item-not-found', 'cancel');
		}
		const held = (await delegates.formSubscriptions?.({ requesterJid: iq.attrs.from, ...(parsed && { name: parsed.name }) })) ?? [];
		return resultFor(
			iq,
			xml(
				'pubsub',
				{ xmlns: NS_PUBSUB },
				xml(
					'subscriptions',
					{ node },
					...held.map((subscription) =>
						xml('subscription', {
							node: `${SUBMITTED_NODE_PREFIX}${subscription.name}`,
							jid: subscription.jid,
							subid: subscription.subid,
							subscription: 'subscribed',
						}),
					),
				),
			),
		);
	}
}
