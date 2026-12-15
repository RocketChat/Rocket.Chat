import type { IRocketChatRecord } from './IRocketChatRecord';

/**
 * The kinds of field a form may ask for (fmn-spiral-6 pubsub-forms R11): the XEP-0004 types, and a date-time or a
 * number as a single-line text the XEP-0122 rules of the type constrain. No type carries a file (SREQ-67).
 */
export type XmppFormFieldType = 'text-single' | 'text-multi' | 'list-single' | 'list-multi' | 'boolean' | 'datetime' | 'number';

export type XmppFormFieldOption = { label: string; value: string };

/** A field of a form, as its administrator defined it */
export type IXmppFormField = {
	/** The field's name in the data form, unique in the form */
	var: string;
	label: string;
	type: XmppFormFieldType;
	required: boolean;
	description?: string;
	/** What a list field offers */
	options?: XmppFormFieldOption[];
	/** The smallest and largest value a number or a date-time takes (XEP-0122 range) */
	min?: string;
	max?: string;
	/** A pattern a single-line text must match (XEP-0122 regex) */
	regex?: string;
};

/** A remote entity subscribed to a form's completed forms (XEP-0060 section 6.1) */
export type IXmppFormSubscription = {
	/** The JID notifications go to, as the subscriber gave it */
	jid: string;
	/** Its bare JID, which its subscriptions are listed and removed by */
	bareJid: string;
	subid: string;
	ts: Date;
};

/** A form this server publishes over pub-sub, whose completed forms land in one room (fmn-spiral-6 pubsub-forms) */
export interface IXmppForm extends IRocketChatRecord {
	/** What names the form's nodes after this server's domain, unique; never changed once published */
	slug: string;
	title: string;
	description?: string;
	/** The room completed forms are stored in */
	rid: string;
	fields: IXmppFormField[];
	/** The id of the template item, a new one at every edit */
	version: number;
	subscriptions: IXmppFormSubscription[];
	createdAt: Date;
	createdBy: { _id: string; username?: string };
	updatedBy: { _id: string; username?: string };
}

/** A completed form a message carries, with the fields as the form had them when it was sent (fmn-spiral-6 pubsub-forms R7, R11) */
export type IMessageXmppForm = {
	formId: string;
	slug: string;
	title: string;
	/** The template item the form was filled in from */
	version: number;
	fields: Array<{ var: string; label: string; type: XmppFormFieldType; values: string[] }>;
};
