import { XMPPServer } from '@rocket.chat/core-services';
import type { XmppFormRefusal } from '@rocket.chat/core-services';
import type { IRoom, IXmppForm } from '@rocket.chat/core-typings';
import { Rooms, XmppForms } from '@rocket.chat/models';
import {
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import { formTemplateNodeOf, normalizeDomain } from '@rocket.chat/xmpp-server';

import type { XmppFormView } from './formSchemas';
import {
	GETXmppFormsForRoomQuerySchema,
	GETXmppFormsForRoomResponseSchema,
	GETXmppFormsInfoQuerySchema,
	GETXmppFormsListQuerySchema,
	GETXmppFormsListResponseSchema,
	POSTXmppFormsImportTestFormBodySchema,
	POSTXmppFormsRetractBodySchema,
	POSTXmppFormsSaveBodySchema,
	POSTXmppFormsSubmitBodySchema,
	POSTXmppFormsSubmitResponseSchema,
	SuccessResponseSchema,
	XmppFormResponseSchema,
} from './formSchemas';
import type { ExtractRoutesFromAPI } from '../../../../server/api/ApiClass';
import { API } from '../../../../server/api/api';
import { getPaginationItems } from '../../../../server/api/lib/getPaginationItems';
import { canAccessRoomAsync } from '../../../../server/lib/authorization/canAccessRoom';
import { canSendMessageAsync } from '../../../../server/lib/authorization/canSendMessage';
import { isXMPPServerEnabled } from '../../../../server/services/federation/utils';
import { settings } from '../../../../server/settings';

const errorResponses = {
	400: validateBadRequestErrorResponse,
	401: validateUnauthorizedErrorResponse,
	403: validateForbiddenErrorResponse,
};

/** Completed forms are messages, so a user may not send them faster than a person fills them in */
const submitRateLimiterOptions = { numRequestsAllowed: 10, intervalTimeInMS: 60_000 };

type FormRefusalReason = XmppFormRefusal['reason'] | 'forms-off';

/** The failure a refused form answers with; a label the room refused keeps the error it was refused with */
export const formRefusal = ({ reason, detail, field }: { reason: FormRefusalReason; detail?: string; field?: string }) => {
	const error = reason === 'refused' && detail?.startsWith('error-') ? detail : `error-xmpp-form-${reason}`;
	return API.v1.failure(error, error, undefined, { details: { reason, ...(detail && { detail }), ...(field && { field }) } });
};

/** The XMPP domain forms are published under, once one is set */
function formsDomain(): string | undefined {
	try {
		return normalizeDomain(settings.get<string>('XMPP_Server_Domain') ?? '') || undefined;
	} catch {
		return undefined;
	}
}

/** Whether rooms offer their forms: the XMPP server is on and publishes forms (R1, R9) */
const formsOn = (): boolean => isXMPPServerEnabled() && settings.get<boolean>('XMPP_Server_Forms') === true;

async function viewsOf(forms: IXmppForm[]): Promise<XmppFormView[]> {
	const domain = formsDomain();
	const rooms = await Rooms.findByIds([...new Set(forms.map(({ rid }) => rid))], {
		projection: { _id: 1, name: 1, fname: 1 },
	}).toArray();
	const names = new Map(rooms.map((room: Pick<IRoom, '_id' | 'name' | 'fname'>) => [room._id, room.fname ?? room.name]));
	return forms.map((form) => {
		const roomName = names.get(form.rid);
		return {
			_id: form._id,
			slug: form.slug,
			title: form.title,
			...(form.description && { description: form.description }),
			rid: form.rid,
			...(roomName && { roomName }),
			fields: form.fields,
			version: form.version,
			...(domain && { node: formTemplateNodeOf(domain, form.slug) }),
			subscribers: form.subscriptions.length,
			updatedAt: new Date(form._updatedAt).toISOString(),
			updatedBy: form.updatedBy,
		};
	});
}

const xmppFormEndpoints = API.v1
	.get(
		'xmpp/forms.list',
		{
			authRequired: true,
			license: ['federation'],
			permissionsRequired: ['manage-xmpp-forms'],
			query: GETXmppFormsListQuerySchema,
			response: { 200: GETXmppFormsListResponseSchema, ...errorResponses },
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { cursor, totalCount } = XmppForms.findPaginatedByText(this.queryParams.text, {
				sort: { title: 1 },
				skip: offset,
				limit: count,
			});
			const [forms, total] = await Promise.all([cursor.toArray(), totalCount]);
			const domain = formsDomain();
			return API.v1.success({
				forms: await viewsOf(forms),
				...(domain && { service: `pubsub.${domain}` }),
				count: forms.length,
				offset,
				total,
			});
		},
	)
	.get(
		'xmpp/forms.info',
		{
			authRequired: true,
			license: ['federation'],
			permissionsRequired: ['manage-xmpp-forms'],
			query: GETXmppFormsInfoQuerySchema,
			response: { 200: XmppFormResponseSchema, ...errorResponses },
		},
		async function action() {
			const form = await XmppForms.findOneById(this.queryParams.formId);
			if (!form) {
				return formRefusal({ reason: 'not-found' });
			}
			const [view] = await viewsOf([form]);
			return API.v1.success({ form: view });
		},
	)
	.post(
		'xmpp/forms.save',
		{
			authRequired: true,
			license: ['federation'],
			permissionsRequired: ['manage-xmpp-forms'],
			body: POSTXmppFormsSaveBodySchema,
			response: { 200: XmppFormResponseSchema, ...errorResponses },
		},
		async function action() {
			if (!isXMPPServerEnabled()) {
				return formRefusal({ reason: 'forms-off' });
			}
			const { formId, ...input } = this.bodyParams;
			const outcome = await XMPPServer.saveXmppForm({ _id: this.userId, username: this.user.username }, input, formId);
			if (!outcome.ok) {
				return formRefusal(outcome);
			}
			const [view] = await viewsOf([outcome.form]);
			return API.v1.success({ form: view });
		},
	)
	.post(
		'xmpp/forms.importTestForm',
		{
			authRequired: true,
			license: ['federation'],
			permissionsRequired: ['manage-xmpp-forms'],
			body: POSTXmppFormsImportTestFormBodySchema,
			response: { 200: XmppFormResponseSchema, ...errorResponses },
		},
		async function action() {
			if (!isXMPPServerEnabled()) {
				return formRefusal({ reason: 'forms-off' });
			}
			const outcome = await XMPPServer.importXmppTestForm({ _id: this.userId, username: this.user.username }, this.bodyParams.rid);
			if (!outcome.ok) {
				return formRefusal(outcome);
			}
			const [view] = await viewsOf([outcome.form]);
			return API.v1.success({ form: view });
		},
	)
	.post(
		'xmpp/forms.retract',
		{
			authRequired: true,
			license: ['federation'],
			permissionsRequired: ['manage-xmpp-forms'],
			body: POSTXmppFormsRetractBodySchema,
			response: { 200: SuccessResponseSchema, ...errorResponses },
		},
		async function action() {
			if (!isXMPPServerEnabled()) {
				return formRefusal({ reason: 'forms-off' });
			}
			if (!(await XMPPServer.retractXmppForm(this.bodyParams.formId))) {
				return formRefusal({ reason: 'not-found' });
			}
			return API.v1.success();
		},
	)
	.get(
		'xmpp/forms.forRoom',
		{
			authRequired: true,
			license: ['federation'],
			query: GETXmppFormsForRoomQuerySchema,
			response: { 200: GETXmppFormsForRoomResponseSchema, ...errorResponses },
		},
		async function action() {
			if (!formsOn()) {
				return API.v1.success({ forms: [] });
			}
			const room = await Rooms.findOneById(this.queryParams.rid);
			if (!room || !(await canAccessRoomAsync(room, { _id: this.userId }))) {
				return API.v1.forbidden();
			}
			const forms = await XmppForms.findByRoomId(room._id).toArray();
			return API.v1.success({ forms: await viewsOf(forms) });
		},
	)
	.post(
		'xmpp/forms.submit',
		{
			authRequired: true,
			license: ['federation'],
			body: POSTXmppFormsSubmitBodySchema,
			rateLimiterOptions: submitRateLimiterOptions,
			response: { 200: POSTXmppFormsSubmitResponseSchema, ...errorResponses },
		},
		async function action() {
			if (!formsOn()) {
				return formRefusal({ reason: 'forms-off' });
			}
			const { formId, values, securityLabel } = this.bodyParams;
			const form = await XmppForms.findOneById<Pick<IXmppForm, '_id' | 'rid'>>(formId, { projection: { _id: 1, rid: 1 } });
			if (!form) {
				return formRefusal({ reason: 'not-found' });
			}
			try {
				await canSendMessageAsync(form.rid, this.user);
			} catch {
				return API.v1.forbidden();
			}
			const outcome = await XMPPServer.submitXmppForm(this.userId, form._id, values, securityLabel);
			if (!outcome.ok) {
				return formRefusal(outcome);
			}
			return API.v1.success({ mid: outcome.mid });
		},
	);

export type XmppFormEndpoints = ExtractRoutesFromAPI<typeof xmppFormEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends XmppFormEndpoints {}
}
