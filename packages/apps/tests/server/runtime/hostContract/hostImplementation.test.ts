import * as assert from 'node:assert';
import { describe, it } from 'node:test';
import { format } from 'node:util';

import { InputError } from '@rocket.chat/apps/protocol/dist/rpc/server';

import { notification, request } from '../../../../protocol/src/framing/jsonrpc';
import type { AppBridges } from '../../../../src/server/bridges';
import { hostImplementation, type HostContext } from '../../../../src/server/runtime/hostContract';

type Calls = { name: string; args: unknown[] }[];

const MESSAGE = { id: 'm1', room: { id: 'r1' }, sender: { id: 'u1' } };

/** The valid params of every room path, each with the host method it calls and the arguments it must get, the app id apart. */
const ROOM_PARAMS = {
	'room.create': { method: 'doCreate', params: { room: { type: 'c' }, members: ['a'] }, args: [{ type: 'c' }, ['a']] },
	'room.getById': { method: 'doGetById', params: { roomId: 'r1' }, args: ['r1'] },
	'room.getByName': { method: 'doGetByName', params: { roomName: 'general' }, args: ['general'] },
	'room.getCreatorById': { method: 'doGetCreatorById', params: { roomId: 'r1' }, args: ['r1'] },
	'room.getCreatorByName': { method: 'doGetCreatorByName', params: { roomName: 'general' }, args: ['general'] },
	'room.getDirectByUsernames': { method: 'doGetDirectByUsernames', params: { usernames: ['a', 'b'] }, args: [['a', 'b']] },
	'room.getMembers': { method: 'doGetMembers', params: { roomId: 'r1' }, args: ['r1'] },
	'room.getAllRooms': {
		method: 'doGetAllRooms',
		params: { filters: { teams: true }, options: { limit: 10, skip: 0 } },
		args: [{ teams: true }, { limit: 10, skip: 0 }],
	},
	'room.update': { method: 'doUpdate', params: { room: { id: 'r1' }, members: ['a'] }, args: [{ id: 'r1' }, ['a']] },
	'room.createDiscussion': {
		method: 'doCreateDiscussion',
		params: { room: { creator: { id: 'u1' }, parentRoom: { id: 'r1' } }, parentMessage: MESSAGE, reply: 'hi', members: ['a'] },
		args: [{ creator: { id: 'u1' }, parentRoom: { id: 'r1' } }, MESSAGE, 'hi', ['a']],
	},
	'room.delete': { method: 'doDelete', params: { room: 'r1' }, args: ['r1'] },
	'room.getModerators': { method: 'doGetModerators', params: { roomId: 'r1' }, args: ['r1'] },
	'room.getOwners': { method: 'doGetOwners', params: { roomId: 'r1' }, args: ['r1'] },
	'room.getLeaders': { method: 'doGetLeaders', params: { roomId: 'r1' }, args: ['r1'] },
	'room.getMessages': {
		method: 'doGetMessages',
		params: { roomId: 'r1', options: { limit: 5, showThreadMessages: true } },
		args: ['r1', { limit: 5, showThreadMessages: true }],
	},
	'room.removeUsers': { method: 'doRemoveUsers', params: { roomId: 'r1', usernames: ['a'] }, args: ['r1', ['a']] },
	'room.getUnreadByUser': {
		method: 'doGetUnreadByUser',
		params: { roomId: 'r1', uid: 'u1', options: { limit: 5, skip: 0, sort: { createdAt: 'asc' }, showThreadMessages: true } },
		args: ['r1', 'u1', { limit: 5, skip: 0, sort: { createdAt: 'asc' }, showThreadMessages: true }],
	},
	'room.getUserUnreadMessageCount': { method: 'doGetUserUnreadMessageCount', params: { roomId: 'r1', uid: 'u1' }, args: ['r1', 'u1'] },
} as const;

const USER_ENTRY = { id: 'u1', username: 'user', name: 'User' };
const NEW_USER = { username: 'bot', name: 'Bot' };
const EXPIRES = new Date(0);

/** The valid params of every user path, with the host method it calls and the arguments it must get, the app id included. */
const USER_CALLS = [
	{ path: 'user.getById', method: 'doGetById', params: { id: 'u1' }, args: ['u1', 'real-app'] },
	{ path: 'user.getByUsername', method: 'doGetByUsername', params: { username: 'user' }, args: ['user', 'real-app'] },
	{ path: 'user.getBySipExtension', method: 'doGetBySipExtension', params: { extension: '100' }, args: ['100', 'real-app'] },
	{ path: 'user.getAppUser', method: 'doGetAppUser', params: {}, args: ['real-app'] },
	{
		path: 'user.create',
		method: 'doCreate',
		params: { data: NEW_USER, options: { verified: true } },
		args: [NEW_USER, 'real-app', { verified: true }],
	},
	{
		path: 'user.update',
		method: 'doUpdate',
		params: { user: USER_ENTRY, updates: { statusText: 'brb', status: 'away' } },
		args: [USER_ENTRY, { statusText: 'brb', status: 'away' }, 'real-app'],
	},
	{ path: 'user.getUserUnreadMessageCount', method: 'doGetUserUnreadMessageCount', params: { uid: 'u1' }, args: ['u1', 'real-app'] },
	{ path: 'user.getUserRoomIds', method: 'doGetUserRoomIds', params: { userId: 'u1' }, args: ['u1', 'real-app'] },
	{
		path: 'user.deleteUsersCreatedByApp',
		method: 'doDeleteUsersCreatedByApp',
		params: { targetAppId: 'target-app', type: 'bot' },
		args: ['target-app', 'bot'],
	},
	{
		path: 'user.deactivate',
		method: 'doDeactivate',
		params: { userId: 'u1', confirmRelinquish: true },
		args: ['u1', true, 'real-app'],
	},
	{
		path: 'user.setActiveState',
		method: 'doSetActiveState',
		params: {
			userId: 'u1',
			state: { statusDefault: 'busy', statusSource: 'manual', statusText: 't', statusExpiresAt: EXPIRES, statusId: 's1' },
		},
		args: ['u1', { statusDefault: 'busy', statusSource: 'manual', statusText: 't', statusExpiresAt: EXPIRES, statusId: 's1' }, 'real-app'],
	},
	{ path: 'user.endActiveState', method: 'doEndActiveState', params: { userId: 'u1', statusId: 's1' }, args: ['u1', 'real-app', 's1'] },
] as const;

const VISITOR = { token: 'tok', id: 'v1', username: 'visitor', name: 'Visitor' };
const LIVECHAT_ROOM = { id: 'lr1', visitor: VISITOR };
const EXTERNAL_ID = { entityId: 'e1', metadata: { a: 1 } };
const AGENT = { id: 'u1' };
const EXTRA_PARAMS = { source: { type: 'app', label: 'L' }, customFields: { k: 'v' } };
const TRANSFER_DATA = { currentRoom: LIVECHAT_ROOM, targetAgent: AGENT, targetDepartment: 'd1' };
const LIVECHAT_MESSAGE = { room: { id: 'lr1' }, token: 'tok', visitor: VISITOR, text: 'hi' };
const CUSTOM_FIELDS = { token: 'tok', key: 'k', value: 'v', overwrite: true };

/** The valid params of every livechat path, with the host method it calls and the arguments it must get, the app id included. */
const LIVECHAT_CALLS = [
	{ path: 'livechat.isOnline', method: 'doIsOnline', params: { departmentId: 'd1' }, args: ['d1', 'real-app'] },
	{ path: 'livechat.isOnlineAsync', method: 'doIsOnlineAsync', params: { departmentId: 'd1' }, args: ['d1', 'real-app'] },
	{
		path: 'livechat.createMessage',
		method: 'doCreateMessage',
		params: { message: LIVECHAT_MESSAGE },
		args: [LIVECHAT_MESSAGE, 'real-app'],
	},
	{ path: 'livechat.createVisitor', method: 'doCreateVisitor', params: { visitor: VISITOR }, args: [VISITOR, 'real-app'] },
	{
		path: 'livechat.createAndReturnVisitor',
		method: 'doCreateAndReturnVisitor',
		params: { visitor: VISITOR },
		args: [VISITOR, 'real-app'],
	},
	{ path: 'livechat.findVisitors', method: 'doFindVisitors', params: { query: { name: 'x' } }, args: [{ name: 'x' }, 'real-app'] },
	{ path: 'livechat.findVisitorById', method: 'doFindVisitorById', params: { id: 'v1' }, args: ['v1', 'real-app'] },
	{ path: 'livechat.findVisitorByEmail', method: 'doFindVisitorByEmail', params: { email: 'a@b.c' }, args: ['a@b.c', 'real-app'] },
	{ path: 'livechat.findVisitorByToken', method: 'doFindVisitorByToken', params: { token: 'tok' }, args: ['tok', 'real-app'] },
	{
		path: 'livechat.findVisitorByPhoneNumber',
		method: 'doFindVisitorByPhoneNumber',
		params: { phoneNumber: '+1' },
		args: ['+1', 'real-app'],
	},
	{
		path: 'livechat.resolveVisitor',
		method: 'doResolveVisitor',
		params: { externalId: EXTERNAL_ID, contactData: { phone: '+1' } },
		args: [EXTERNAL_ID, { phone: '+1' }, 'real-app'],
	},
	{
		path: 'livechat.transferVisitor',
		method: 'doTransferVisitor',
		params: { visitor: VISITOR, transferData: TRANSFER_DATA },
		args: [VISITOR, TRANSFER_DATA, 'real-app'],
	},
	{
		path: 'livechat.updateVisitorExternalId',
		method: 'doUpdateVisitorExternalId',
		params: { visitorId: 'v1', externalId: EXTERNAL_ID },
		args: ['v1', EXTERNAL_ID, 'real-app'],
	},
	{
		path: 'livechat.createRoom',
		method: 'doCreateRoom',
		params: { visitor: VISITOR, agent: AGENT, extraParams: EXTRA_PARAMS },
		args: [VISITOR, AGENT, 'real-app', EXTRA_PARAMS],
	},
	{
		path: 'livechat.closeRoom',
		method: 'doCloseRoom',
		params: { room: LIVECHAT_ROOM, comment: 'bye', closer: AGENT },
		args: [LIVECHAT_ROOM, 'bye', AGENT, 'real-app'],
	},
	{ path: 'livechat.countOpenRoomsByAgentId', method: 'doCountOpenRoomsByAgentId', params: { agentId: 'u1' }, args: ['u1', 'real-app'] },
	{ path: 'livechat.findOpenRoomsByAgentId', method: 'doFindOpenRoomsByAgentId', params: { agentId: 'u1' }, args: ['u1', 'real-app'] },
	{
		path: 'livechat.findRooms',
		method: 'doFindRooms',
		params: { visitor: VISITOR, departmentId: 'd1' },
		args: [VISITOR, 'd1', 'real-app'],
	},
	{
		path: 'livechat.findDepartmentByIdOrName',
		method: 'doFindDepartmentByIdOrName',
		params: { value: 'sales' },
		args: ['sales', 'real-app'],
	},
	{ path: 'livechat.findDepartmentsEnabledWithAgents', method: 'doFindDepartmentsEnabledWithAgents', params: {}, args: ['real-app'] },
	{
		path: 'livechat.fetchLivechatRoomMessages',
		method: 'do_fetchLivechatRoomMessages',
		params: { roomId: 'lr1' },
		args: ['real-app', 'lr1'],
	},
	{ path: 'livechat.setCustomFields', method: 'doSetCustomFields', params: { data: CUSTOM_FIELDS }, args: [CUSTOM_FIELDS, 'real-app'] },
] as const;

const RECORD = { a: 1 };
const NEW_CALL = { rid: 'r1', providerName: 'jitsi', createdBy: 'u1', title: 'Call' };
const UPLOAD = { id: 'up1', name: 'f.txt', size: 3 };
const UPLOAD_DETAILS = { name: 'f.txt', size: 3, rid: 'r1', userId: 'u1' };
const BUFFER = Buffer.from([1, 2, 3]);
const VERIFY_CONTACT = { contactId: 'ct1', field: 'email', value: 'a@b.c', visitorId: 'v1', roomId: 'r1' };
const ONETIME_JOB = { id: 'job_real-app', when: 'in 1 minute', data: { a: 1 } };
const RECURRING_JOB = { id: 'job_real-app', interval: 60, skipImmediate: true };
const OAUTH_APP = { name: 'app', active: true, redirectUri: 'https://app/callback' };
const ASSOCIATION = { model: 'room', id: 'r1' };
const SLASH_COMMAND = { command: 'cmd', i18nDescription: 'd', i18nParamsExample: 'p', providesPreview: false };
const API = { visibility: 'public', security: 'none', endpoints: [{ path: 'hello', _availableMethods: ['get'] }] };
const HTTP_INFO = { method: 'post', url: 'https://example.com', request: { data: { a: 1 } } };

/**
 * The valid params of every path of the other domains, with the bridge getter and the host method it calls,
 * and the arguments the host method must get, the app id included.
 */
const OTHER_CALLS = [
	{
		path: 'http.call',
		bridge: 'getHttpBridge',
		method: 'doCall',
		params: { info: HTTP_INFO },
		args: [{ ...HTTP_INFO, appId: 'real-app' }],
	},
	{
		path: 'moderation.report',
		bridge: 'getModerationBridge',
		method: 'doReport',
		params: { messageId: 'm1', description: 'spam', userId: 'u1', targetAppId: 'target-app' },
		args: ['m1', 'spam', 'u1', 'target-app'],
	},
	{
		path: 'moderation.dismissReportsByMessageId',
		bridge: 'getModerationBridge',
		method: 'doDismissReportsByMessageId',
		params: { messageId: 'm1', reason: 'ok', action: 'none', targetAppId: 'target-app' },
		args: ['m1', 'ok', 'none', 'target-app'],
	},
	{
		path: 'moderation.dismissReportsByUserId',
		bridge: 'getModerationBridge',
		method: 'doDismissReportsByUserId',
		params: { userId: 'u1', reason: 'ok', action: 'none', targetAppId: 'target-app' },
		args: ['u1', 'ok', 'none', 'target-app'],
	},
	...(
		[
			['getById', 'doGetById', { id: 'h1', uid: 'u1' }, ['h1', 'u1']],
			['getByCallId', 'doGetByCallId', { callId: 'c1', uid: 'u1' }, ['c1', 'u1']],
			[
				'search',
				'doSearch',
				{ uid: 'u1', filters: { direction: 'inbound' }, pagination: { count: 10 } },
				['u1', { direction: 'inbound' }, { count: 10 }],
			],
			['search', 'doSearch', { uid: 'u1' }, ['u1', undefined, undefined]],
		] as const
	).map(([name, method, params, args]) => ({
		path: `callHistory.${name}` as const,
		bridge: 'getCallHistoryBridge' as const,
		method,
		params,
		args: [...args, 'real-app'],
	})),
	...(
		[
			['getById', 'doGetById', { contactId: 'ct1' }, ['ct1']],
			['verifyContact', 'doVerifyContact', { verifyContactChannelParams: VERIFY_CONTACT }, [VERIFY_CONTACT]],
			['addContactEmail', 'doAddContactEmail', { contactId: 'ct1', email: 'a@b.c' }, ['ct1', 'a@b.c']],
		] as const
	).map(([name, method, params, args]) => ({
		path: `contact.${name}` as const,
		bridge: 'getContactBridge' as const,
		method,
		params,
		args: [...args, 'real-app'],
	})),
	{
		path: 'cloudWorkspace.getWorkspaceToken' as const,
		bridge: 'getCloudWorkspaceBridge' as const,
		method: 'doGetWorkspaceToken',
		params: { scope: 'marketplace' },
		args: ['marketplace', 'real-app'],
	},
	{
		// The bridge reads the members of any room and takes no app id.
		path: 'internal.getUsernamesOfRoomById' as const,
		bridge: 'getInternalBridge' as const,
		method: 'doGetUsernamesOfRoomById',
		params: { roomId: 'r1' },
		args: ['r1'],
	},
	{
		path: 'uiInteraction.notifyUser' as const,
		bridge: 'getUiInteractionBridge' as const,
		method: 'doNotifyUser',
		params: { user: { id: 'u1' }, interaction: { type: 'modal.close', triggerId: 't1', appId: 'other' } },
		args: [{ id: 'u1' }, { type: 'modal.close', triggerId: 't1', appId: 'real-app' }, 'real-app'],
	},
	{
		path: 'thread.getById' as const,
		bridge: 'getThreadBridge' as const,
		method: 'doGetById',
		params: { messageId: 'm1' },
		args: ['m1', 'real-app'],
	},
	...(['getValueByName', 'isReadable', 'isSet'] as const).map((name) => ({
		path: `environmentalVariable.${name}` as const,
		bridge: 'getEnvironmentalVariableBridge' as const,
		method: `do${name[0].toUpperCase()}${name.slice(1)}`,
		params: { envVarName: 'NODE_ENV' },
		args: ['NODE_ENV', 'real-app'],
	})),
	...(
		[
			['getById', 'doGetById', { id: 'up1' }, ['up1']],
			['getBuffer', 'doGetBuffer', { upload: UPLOAD }, [UPLOAD]],
			['createUpload', 'doCreateUpload', { details: UPLOAD_DETAILS, buffer: BUFFER }, [UPLOAD_DETAILS, BUFFER]],
		] as const
	).map(([name, method, params, args]) => ({
		path: `upload.${name}` as const,
		bridge: 'getUploadBridge' as const,
		method,
		params,
		args: [...args, 'real-app'],
	})),
	...(
		[
			['getById', 'doGetById', { callId: 'c1' }, ['c1']],
			['create', 'doCreate', { call: NEW_CALL }, [NEW_CALL]],
			['update', 'doUpdate', { call: { _id: 'c1', status: 1 } }, [{ _id: 'c1', status: 1 }]],
		] as const
	).map(([name, method, params, args]) => ({
		path: `videoConference.${name}` as const,
		bridge: 'getVideoConferenceBridge' as const,
		method,
		params,
		args: [...args, 'real-app'],
	})),
	...(
		[
			['create', 'doCreate', { oAuthApp: OAUTH_APP }, [OAUTH_APP]],
			['getById', 'doGetByid', { id: 'o1' }, ['o1']],
			['getByName', 'doGetByName', { name: 'app' }, ['app']],
			['update', 'doUpdate', { oAuthApp: OAUTH_APP, id: 'o1' }, [OAUTH_APP, 'o1']],
			['delete', 'doDelete', { id: 'o1' }, ['o1']],
		] as const
	).map(([name, method, params, args]) => ({
		path: `oauthApps.${name}` as const,
		bridge: 'getOAuthAppsBridge' as const,
		method,
		params,
		args: [...args, 'real-app'],
	})),
	...(
		[
			['scheduleOnce', 'doScheduleOnce', { job: ONETIME_JOB }, [ONETIME_JOB]],
			['scheduleRecurring', 'doScheduleRecurring', { job: RECURRING_JOB }, [RECURRING_JOB]],
			['cancelJob', 'doCancelJob', { jobId: 'job_real-app' }, ['job_real-app']],
			['cancelAllJobs', 'doCancelAllJobs', {}, []],
		] as const
	).map(([name, method, params, args]) => ({
		path: `scheduler.${name}` as const,
		bridge: 'getSchedulerBridge' as const,
		method,
		params,
		args: [...args, 'real-app'],
	})),
	...(
		[
			['getOneById', 'doGetOneById', { id: 's1' }, ['s1']],
			['hideGroup', 'doHideGroup', { name: 'g1' }, ['g1']],
			['hideSetting', 'doHideSetting', { id: 's1' }, ['s1']],
			['isReadableById', 'doIsReadableById', { id: 's1' }, ['s1']],
			['updateOne', 'doUpdateOne', { setting: { id: 's1', value: 'v' } }, [{ id: 's1', value: 'v' }]],
			['incrementValue', 'doIncrementValue', { id: 's1', value: 2 }, ['s1', 2]],
		] as const
	).map(([name, method, params, args]) => ({
		path: `serverSetting.${name}` as const,
		bridge: 'getServerSettingBridge' as const,
		method,
		params,
		args: [...args, 'real-app'],
	})),
	...(
		[
			['create', 'doCreate', { data: RECORD }, [RECORD]],
			['createWithAssociations', 'doCreateWithAssociations', { data: RECORD, associations: [ASSOCIATION] }, [RECORD, [ASSOCIATION]]],
			['readById', 'doReadById', { id: 'rec1' }, ['rec1']],
			['readByAssociations', 'doReadByAssociations', { associations: [ASSOCIATION] }, [[ASSOCIATION]]],
			['remove', 'doRemove', { id: 'rec1' }, ['rec1']],
			['removeByAssociations', 'doRemoveByAssociations', { associations: [ASSOCIATION] }, [[ASSOCIATION]]],
			['update', 'doUpdate', { id: 'rec1', data: RECORD, upsert: true }, ['rec1', RECORD, true]],
			[
				'updateByAssociations',
				'doUpdateByAssociations',
				{ associations: [ASSOCIATION], data: RECORD, upsert: false },
				[[ASSOCIATION], RECORD, false],
			],
		] as const
	).map(([name, method, params, args]) => ({
		path: `persistence.${name}` as const,
		bridge: 'getPersistenceBridge' as const,
		method,
		params,
		args: [...args, 'real-app'],
	})),
	...(
		[
			['provideSlashCommand', 'doProvideSlashCommand', { command: SLASH_COMMAND }, [SLASH_COMMAND]],
			['modifySlashCommand', 'doModifySlashCommand', { command: SLASH_COMMAND }, [SLASH_COMMAND]],
			['enableSlashCommand', 'doEnableSlashCommand', { command: 'cmd' }, ['cmd']],
			['disableSlashCommand', 'doDisableSlashCommand', { command: 'cmd' }, ['cmd']],
			['provideApi', 'doProvideApi', { api: API }, [API]],
			['listApis', 'doListApis', {}, []],
			['registerProcessors', 'doRegisterProcessors', { processors: [{ id: 'p1' }] }, [[{ id: 'p1' }]]],
			['registerActionButton', 'doRegisterActionButton', { button: { actionId: 'b1' } }, [{ actionId: 'b1' }]],
			['registerExternalComponent', 'doRegisterExternalComponent', { externalComponent: { name: 'c1' } }, [{ name: 'c1' }]],
			['provideVideoConfProvider', 'doProvideVideoConfProvider', { provider: { name: 'v1' } }, [{ name: 'v1' }]],
			[
				'registerOutboundProvider',
				'doRegisterOutboundProvider',
				{ provider: { name: 'o1', type: 'email' } },
				[{ name: 'o1', type: 'email', appId: 'real-app' }],
			],
			['provideSetting', 'doProvideSetting', { setting: { id: 's1' } }, [{ id: 's1' }]],
			['getSettingById', 'doGetSettingById', { id: 's1' }, ['s1']],
			['updateSettingValue', 'doUpdateSettingValue', { id: 's1', value: 2 }, ['s1', 2]],
			[
				'updateSettingSelectOptions',
				'doUpdateSettingSelectOptions',
				{ id: 's1', values: [{ key: 'k', i18nLabel: 'K' }] },
				['s1', [{ key: 'k', i18nLabel: 'K' }]],
			],
		] as const
	).map(([name, method, params, args]) => ({
		path: `appResource.${name}` as const,
		bridge: 'getAppResourceBridge' as const,
		method,
		params,
		args: [...args, 'real-app'],
	})),
] as const;

/** The appResource paths that register a resource, and so answer null without a host call while the subprocess restarts. */
const REGISTRATION_PATHS = [
	'appResource.provideSlashCommand',
	'appResource.provideApi',
	'appResource.registerProcessors',
	'appResource.registerActionButton',
	'appResource.registerExternalComponent',
	'appResource.provideVideoConfProvider',
	'appResource.registerOutboundProvider',
	'appResource.provideSetting',
];

/** One bridge for each getter of OTHER_CALLS, with a recording method for each of its host methods. */
const otherBridges = (track: (name: string, result: unknown) => (...args: unknown[]) => Promise<unknown>) =>
	Object.fromEntries(
		[...new Set(OTHER_CALLS.map(({ bridge }) => bridge))].map((bridge) => {
			const methods = Object.fromEntries(
				OTHER_CALLS.filter((call) => call.bridge === bridge).map(({ method }) => [method, track(method, undefined)]),
			);

			return [bridge, () => methods];
		}),
	);

const makeContext = (
	overrides: Partial<Record<'sendEmail' | 'getOne' | 'getCustom' | 'getById' | 'create', (...args: unknown[]) => unknown>> = {},
) => {
	const calls: Calls = [];
	const logs: string[] = [];

	const track =
		(name: string, result: unknown, override?: (...args: unknown[]) => unknown) =>
		async (...args: unknown[]) => {
			calls.push({ name, args });

			return override ? override(...args) : result;
		};

	const bridges = {
		...otherBridges(track),
		getEmailBridge: () => ({ doSendEmail: track('doSendEmail', undefined, overrides.sendEmail) }),
		getMessageBridge: () => ({
			doGetById: track('doGetById', MESSAGE, overrides.getById),
			doCreate: track('doCreate', 'm1', overrides.create),
			doTyping: track('doTyping', undefined),
			doDelete: track('doDelete', undefined),
			doNotifyUser: track('doNotifyUser', undefined),
			doNotifyRoom: track('doNotifyRoom', undefined),
			doUpdate: track('doUpdate', undefined),
			doAddReaction: track('doAddReaction', undefined),
			doRemoveReaction: track('doRemoveReaction', undefined),
		}),
		getRoomBridge: () =>
			Object.fromEntries(Object.values(ROOM_PARAMS).map(({ method }) => [method, track(method, method === 'doCreate' ? 'r1' : undefined)])),
		getLivechatBridge: () => Object.fromEntries(LIVECHAT_CALLS.map(({ method }) => [method, track(method, undefined)])),
		getUserBridge: () =>
			Object.fromEntries(USER_CALLS.map(({ method }) => [method, track(method, method === 'doGetAppUser' ? USER_ENTRY : undefined)])),
		getRoleBridge: () => ({
			doGetOneByIdOrName: track('doGetOneByIdOrName', { id: 'r1' }, overrides.getOne),
			doGetCustomRoles: track('doGetCustomRoles', [{ id: 'r1' }], overrides.getCustom),
		}),
	} as unknown as AppBridges;

	const ctx: HostContext = {
		appId: 'real-app',
		bridges,
		getAppResourceBridge: (bridges as unknown as { getAppResourceBridge: HostContext['getAppResourceBridge'] }).getAppResourceBridge,
		isRestarting: () => false,
		debug: ((...args: unknown[]) => {
			logs.push(format(...(args as [string, ...unknown[]])));
		}) as unknown as HostContext['debug'],
		onReady: () => void calls.push({ name: 'onReady', args: [] }),
		onLog: (params) => void calls.push({ name: 'onLog', args: [params] }),
		onUnhandledError: (kind, error) => void calls.push({ name: 'onUnhandledError', args: [kind, error] }),
	};

	return { ctx, calls, logs };
};

describe('hostImplementation', () => {
	it('sends the email through doSendEmail with the context appId', async () => {
		const { ctx, calls } = makeContext();
		const email = { to: 'a@b.c', subject: 'Hi', text: 'body' };

		assert.strictEqual(await hostImplementation.call('email.sendEmail', { email }, ctx), undefined);
		assert.deepStrictEqual(calls, [{ name: 'doSendEmail', args: [email, 'real-app'] }]);
	});

	it('reads a role through doGetOneByIdOrName and returns the result unchanged', async () => {
		const { ctx, calls } = makeContext();

		assert.deepStrictEqual(await hostImplementation.call('role.getOneByIdOrName', { idOrName: 'admin' }, ctx), { id: 'r1' });
		assert.deepStrictEqual(calls, [{ name: 'doGetOneByIdOrName', args: ['admin', 'real-app'] }]);
	});

	it('passes the string APP_ID unchanged and takes the identity from the context', async () => {
		const { ctx, calls } = makeContext();

		await hostImplementation.call('role.getOneByIdOrName', { idOrName: 'APP_ID' }, ctx);

		assert.deepStrictEqual(calls, [{ name: 'doGetOneByIdOrName', args: ['APP_ID', 'real-app'] }]);
	});

	it('lists the custom roles through doGetCustomRoles and returns the result unchanged', async () => {
		const { ctx, calls } = makeContext();

		assert.deepStrictEqual(await hostImplementation.call('role.getCustomRoles', {}, ctx), [{ id: 'r1' }]);
		assert.deepStrictEqual(calls, [{ name: 'doGetCustomRoles', args: ['real-app'] }]);
	});

	it('returns what the do method returns when the permission check fails', async () => {
		const { ctx } = makeContext({ getOne: () => undefined, getCustom: () => undefined });

		assert.strictEqual(await hostImplementation.call('role.getOneByIdOrName', { idOrName: 'x' }, ctx), undefined);
		assert.strictEqual(await hostImplementation.call('role.getCustomRoles', {}, ctx), undefined);
	});

	it('reads a message through doGetById with the context appId and returns the result unchanged', async () => {
		const { ctx, calls } = makeContext();

		assert.deepStrictEqual(await hostImplementation.call('message.getById', { messageId: 'm1' }, ctx), MESSAGE);
		assert.deepStrictEqual(calls, [{ name: 'doGetById', args: ['m1', 'real-app'] }]);
	});

	it('creates a message through doCreate with the context appId and returns the id', async () => {
		const { ctx, calls } = makeContext();

		assert.strictEqual(await hostImplementation.call('message.create', { message: MESSAGE }, ctx), 'm1');
		assert.deepStrictEqual(calls, [{ name: 'doCreate', args: [MESSAGE, 'real-app'] }]);
	});

	it('passes the arguments of message.notifyUser, message.delete and message.typing in the order of the bridge', async () => {
		const { ctx, calls } = makeContext();
		const user = { id: 'u2' };
		const options = { id: 'r1', scope: 'room', username: 'bot', isTyping: true };

		await hostImplementation.call('message.notifyUser', { user, message: MESSAGE }, ctx);
		await hostImplementation.call('message.delete', { message: MESSAGE, user }, ctx);
		await hostImplementation.call('message.typing', { options }, ctx);

		assert.deepStrictEqual(calls, [
			{ name: 'doNotifyUser', args: [user, MESSAGE, 'real-app'] },
			{ name: 'doDelete', args: [MESSAGE, user, 'real-app'] },
			{ name: 'doTyping', args: [options, 'real-app'] },
		]);
	});

	it('accepts a change set of message.update with no room and no sender', async () => {
		const { ctx, calls } = makeContext();
		const message = { id: 'm1', editor: { id: 'u1' }, text: 'new' };

		await hostImplementation.call('message.update', { message }, ctx);

		assert.deepStrictEqual(calls, [{ name: 'doUpdate', args: [message, 'real-app'] }]);
	});

	it('returns what doCreate returns when the permission check fails', async () => {
		const { ctx } = makeContext({ create: () => undefined });

		assert.strictEqual(await hostImplementation.call('message.create', { message: MESSAGE }, ctx), undefined);
	});

	it('passes the fields of the room paths to the host method in the order of the bridge, then the context appId', async () => {
		const { ctx, calls } = makeContext();

		for (const [path, { params }] of Object.entries(ROOM_PARAMS)) {
			await hostImplementation.call(path as keyof typeof ROOM_PARAMS, params as never, ctx);
		}

		assert.deepStrictEqual(
			calls,
			Object.values(ROOM_PARAMS).map(({ method, args }) => ({ name: method, args: [...args, 'real-app'] })),
		);
	});

	it('passes the fields of the user paths to the host method in the order of the bridge, the app id where the bridge puts it', async () => {
		for (const { path, method, params, args } of USER_CALLS) {
			const { ctx, calls } = makeContext();

			await hostImplementation.call(path, params as never, ctx);

			assert.deepStrictEqual(calls, [{ name: method, args }], path);
		}
	});

	it('passes the fields of the livechat paths to the host method in the order of the bridge, the app id where the bridge puts it', async () => {
		for (const { path, method, params, args } of LIVECHAT_CALLS) {
			const { ctx, calls } = makeContext();

			await hostImplementation.call(path, params as never, ctx);

			assert.deepStrictEqual(calls, [{ name: method, args }], path);
		}
	});

	it('passes the fields of the paths of the other domains to the host method in the order of the bridge, the app id where the bridge puts it', async () => {
		for (const { path, method, params, args } of OTHER_CALLS) {
			const { ctx, calls } = makeContext();

			await hostImplementation.call(path, params as never, ctx);

			assert.deepStrictEqual(calls, [{ name: method, args }], path);
		}
	});

	describe('while the subprocess restarts', () => {
		for (const path of REGISTRATION_PATHS) {
			it(`answers ${path} with null and runs no host method`, async () => {
				const { ctx, calls } = makeContext();
				const { params } = OTHER_CALLS.find((call) => call.path === path)!;

				ctx.isRestarting = () => true;

				assert.strictEqual(await hostImplementation.call(path, params as never, ctx), null);
				assert.deepStrictEqual(calls, []);
			});
		}

		it('runs the other appResource paths', async () => {
			for (const { path, method, params, args } of OTHER_CALLS.filter(
				(call) => call.bridge === 'getAppResourceBridge' && !REGISTRATION_PATHS.includes(call.path),
			)) {
				const { ctx, calls } = makeContext();

				ctx.isRestarting = () => true;
				await hostImplementation.call(path, params as never, ctx);

				assert.deepStrictEqual(calls, [{ name: method, args }], path);
			}
		});

		it('rejects the invalid params of a registration path before the restart check', async () => {
			const { ctx, calls } = makeContext();

			ctx.isRestarting = () => true;

			await assert.rejects(
				hostImplementation.call('appResource.provideSlashCommand', { command: { name: 'x' } } as never, ctx),
				InputError,
			);
			assert.deepStrictEqual(calls, []);
		});
	});

	it('rejects an app id in the info of http.call', async () => {
		const { ctx, calls } = makeContext();

		await assert.rejects(hostImplementation.call('http.call', { info: { ...HTTP_INFO, appId: 'other' } } as never, ctx), InputError);
		assert.deepStrictEqual(calls, []);
	});

	it('passes a visitor and a room as the host shapes them to the bridge unchanged', async () => {
		const hostVisitor = {
			id: 'v1',
			token: 'tok',
			username: 'visitor',
			name: 'Visitor',
			phone: null,
			visitorEmails: null,
			status: 'online',
			livechatData: {},
			_unmappedProperties_: {},
		};
		const hostRoom = { id: 'lr1', visitor: hostVisitor };
		const cases = [
			['livechat.createRoom', { visitor: hostVisitor, agent: AGENT }, 'doCreateRoom', [hostVisitor, AGENT, 'real-app', undefined]],
			['livechat.closeRoom', { room: hostRoom, comment: 'bye' }, 'doCloseRoom', [hostRoom, 'bye', undefined, 'real-app']],
		] as const;

		for (const [path, params, method, args] of cases) {
			const { ctx, calls } = makeContext();

			await hostImplementation.call(path, params as never, ctx);

			assert.deepStrictEqual(calls, [{ name: method, args }], path);
		}
	});

	it('passes undefined for the absent optional fields of the livechat paths, keeping the position of the app id', async () => {
		const cases = [
			['livechat.isOnline', {}, 'doIsOnline', [undefined, 'real-app']],
			['livechat.isOnlineAsync', {}, 'doIsOnlineAsync', [undefined, 'real-app']],
			['livechat.findRooms', { visitor: VISITOR }, 'doFindRooms', [VISITOR, undefined, 'real-app']],
			['livechat.findRooms', { visitor: VISITOR, departmentId: null }, 'doFindRooms', [VISITOR, null, 'real-app']],
			['livechat.resolveVisitor', { externalId: EXTERNAL_ID }, 'doResolveVisitor', [EXTERNAL_ID, undefined, 'real-app']],
			['livechat.createRoom', { visitor: VISITOR, agent: AGENT }, 'doCreateRoom', [VISITOR, AGENT, 'real-app', undefined]],
			['livechat.closeRoom', { room: LIVECHAT_ROOM, comment: 'bye' }, 'doCloseRoom', [LIVECHAT_ROOM, 'bye', undefined, 'real-app']],
		] as const;

		for (const [path, params, method, args] of cases) {
			const { ctx, calls } = makeContext();

			await hostImplementation.call(path, params as never, ctx);

			assert.deepStrictEqual(calls, [{ name: method, args }], path);
		}
	});

	it('drops the app id of an external id before the host method of livechat.resolveVisitor, and keeps the other fields', async () => {
		const { ctx, calls } = makeContext();

		await hostImplementation.call('livechat.resolveVisitor', { externalId: { ...EXTERNAL_ID, appId: 'other', extra: 1 } } as never, ctx);
		await hostImplementation.call(
			'livechat.resolveVisitor',
			{ externalId: { ...EXTERNAL_ID, appId: 'other' }, contactData: { phone: '+1' } } as never,
			ctx,
		);

		assert.deepStrictEqual(calls, [
			{ name: 'doResolveVisitor', args: [{ ...EXTERNAL_ID, extra: 1 }, undefined, 'real-app'] },
			{ name: 'doResolveVisitor', args: [EXTERNAL_ID, { phone: '+1' }, 'real-app'] },
		]);
	});

	it('drops the app id of an external id before the host method of livechat.updateVisitorExternalId, and keeps the other fields', async () => {
		const { ctx, calls } = makeContext();

		await hostImplementation.call(
			'livechat.updateVisitorExternalId',
			{ visitorId: 'v1', externalId: { ...EXTERNAL_ID, appId: 'other' } } as never,
			ctx,
		);

		assert.deepStrictEqual(calls, [{ name: 'doUpdateVisitorExternalId', args: ['v1', EXTERNAL_ID, 'real-app'] }]);
	});

	it('rejects a livechat message without the token', async () => {
		const { ctx, calls } = makeContext();

		await assert.rejects(
			hostImplementation.call('livechat.createMessage', { message: { room: { id: 'lr1' }, text: 'hi' } } as never, ctx),
			InputError,
		);
		assert.deepStrictEqual(calls, []);
	});

	it('rejects a key of livechat.setCustomFields that the livechat updater does not send', async () => {
		const { ctx, calls } = makeContext();

		await assert.rejects(
			hostImplementation.call('livechat.setCustomFields', { data: { ...CUSTOM_FIELDS, extra: 1 } } as never, ctx),
			InputError,
		);
		assert.deepStrictEqual(calls, []);
	});

	it('calls doGetAppUser with the context appId only, and returns the app user', async () => {
		const { ctx, calls } = makeContext();

		assert.deepStrictEqual(await hostImplementation.call('user.getAppUser', {}, ctx), USER_ENTRY);
		assert.deepStrictEqual(calls, [{ name: 'doGetAppUser', args: ['real-app'] }]);
	});

	it('gives targetAppId, not the context appId, to doDeleteUsersCreatedByApp', async () => {
		const { ctx, calls } = makeContext();

		await hostImplementation.call('user.deleteUsersCreatedByApp', { targetAppId: 'B', type: 'app' }, ctx);
		await hostImplementation.call('user.deleteUsersCreatedByApp', { targetAppId: 'APP_ID', type: 'bot' }, ctx);

		assert.deepStrictEqual(calls, [
			{ name: 'doDeleteUsersCreatedByApp', args: ['B', 'app'] },
			{ name: 'doDeleteUsersCreatedByApp', args: ['APP_ID', 'bot'] },
		]);
	});

	it('rejects a user type of user.deleteUsersCreatedByApp that is not bot or app', async () => {
		const { ctx, calls } = makeContext();

		await assert.rejects(
			hostImplementation.call('user.deleteUsersCreatedByApp', { targetAppId: 'B', type: 'user' } as never, ctx),
			InputError,
		);
		assert.deepStrictEqual(calls, []);
	});

	it('rejects a key of user.update that the user updater does not send', async () => {
		const { ctx, calls } = makeContext();

		await assert.rejects(
			hostImplementation.call('user.update', { user: USER_ENTRY, updates: { roles: ['admin'] } } as never, ctx),
			InputError,
		);
		assert.deepStrictEqual(calls, []);
	});

	it('gives the app id of the context to doCreate when the descriptor carries an app id, leaves the other fields and does not change the input', async () => {
		const { ctx, calls } = makeContext();
		const data = { ...NEW_USER, appId: 'other', type: 'bot' };

		await hostImplementation.call('user.create', { data, options: { verified: true } } as never, ctx);

		assert.deepStrictEqual(calls, [
			{ name: 'doCreate', args: [{ ...NEW_USER, appId: 'real-app', type: 'bot' }, 'real-app', { verified: true }] },
		]);
		assert.deepStrictEqual(data, { ...NEW_USER, appId: 'other', type: 'bot' });
	});

	it('leaves the app id out of the descriptor that doCreate gets when the app sends none, and does not change the input', async () => {
		const { ctx, calls } = makeContext();
		const data = { ...NEW_USER, type: 'bot' };

		await hostImplementation.call('user.create', { data } as never, ctx);

		assert.deepStrictEqual(calls, [{ name: 'doCreate', args: [{ ...NEW_USER, type: 'bot' }, 'real-app', undefined] }]);
		assert.deepStrictEqual(data, { ...NEW_USER, type: 'bot' });
	});

	it('accepts user.create without options and user.endActiveState without a status id', async () => {
		const { ctx, calls } = makeContext();

		await hostImplementation.call('user.create', { data: NEW_USER }, ctx);
		await hostImplementation.call('user.endActiveState', { userId: 'u1' }, ctx);

		assert.deepStrictEqual(calls, [
			{ name: 'doCreate', args: [NEW_USER, 'real-app', undefined] },
			{ name: 'doEndActiveState', args: ['u1', 'real-app', undefined] },
		]);
	});

	it('passes the arguments of room.createDiscussion in the order of the bridge', async () => {
		const { ctx, calls } = makeContext();
		const room = { creator: { id: 'u1' }, parentRoom: { id: 'r1' }, displayName: 'd' };

		await hostImplementation.call('room.createDiscussion', { room, parentMessage: MESSAGE, reply: 'hi', members: ['a'] }, ctx);
		await hostImplementation.call('room.createDiscussion', { room, members: [] }, ctx);

		assert.deepStrictEqual(calls, [
			{ name: 'doCreateDiscussion', args: [room, MESSAGE, 'hi', ['a'], 'real-app'] },
			{ name: 'doCreateDiscussion', args: [room, undefined, undefined, [], 'real-app'] },
		]);
	});

	it('accepts a change set of room.update with only the id', async () => {
		const { ctx, calls } = makeContext();

		await hostImplementation.call('room.update', { room: { id: 'r1' }, members: [] }, ctx);

		assert.deepStrictEqual(calls, [{ name: 'doUpdate', args: [{ id: 'r1' }, [], 'real-app'] }]);
	});

	it('accepts a room without an id in room.create', async () => {
		const { ctx, calls } = makeContext();
		const room = { type: 'c', creator: { id: 'u1' }, displayName: 'd' };

		assert.strictEqual(await hostImplementation.call('room.create', { room, members: ['a'] }, ctx), 'r1');
		assert.deepStrictEqual(calls, [{ name: 'doCreate', args: [room, ['a'], 'real-app'] }]);
	});

	it('leaves the filters and options of room.getAllRooms to the defaults of the bridge', async () => {
		const { ctx, calls } = makeContext();

		await hostImplementation.call('room.getAllRooms', {}, ctx);

		assert.deepStrictEqual(calls, [{ name: 'doGetAllRooms', args: [undefined, undefined, 'real-app'] }]);
	});

	for (const [path, { params }] of Object.entries(ROOM_PARAMS)) {
		it(`rejects an appId in the params of ${path} and accepts the same params without it`, async () => {
			const rejected = makeContext();

			await assert.rejects(
				hostImplementation.call(path as keyof typeof ROOM_PARAMS, { ...params, appId: 'other' } as never, rejected.ctx),
				InputError,
			);
			assert.deepStrictEqual(rejected.calls, []);

			const accepted = makeContext();

			await hostImplementation.call(path as keyof typeof ROOM_PARAMS, params as never, accepted.ctx);
			assert.strictEqual(accepted.calls.length, 1);
		});
	}

	for (const { path, params } of USER_CALLS) {
		it(`rejects an appId in the params of ${path} and accepts the same params without it`, async () => {
			const rejected = makeContext();

			await assert.rejects(hostImplementation.call(path, { ...params, appId: 'other' } as never, rejected.ctx), InputError);
			assert.deepStrictEqual(rejected.calls, []);

			const accepted = makeContext();

			await hostImplementation.call(path, params as never, accepted.ctx);
			assert.strictEqual(accepted.calls.length, 1);
		});
	}

	for (const { path, params } of LIVECHAT_CALLS) {
		it(`rejects an appId in the params of ${path} and accepts the same params without it`, async () => {
			const rejected = makeContext();

			await assert.rejects(hostImplementation.call(path, { ...params, appId: 'other' } as never, rejected.ctx), InputError);
			assert.deepStrictEqual(rejected.calls, []);

			const accepted = makeContext();

			await hostImplementation.call(path, params as never, accepted.ctx);
			assert.strictEqual(accepted.calls.length, 1);
		});
	}

	for (const { path, params } of OTHER_CALLS) {
		it(`rejects an appId in the params of ${path} and accepts the same params without it`, async () => {
			const rejected = makeContext();

			await assert.rejects(hostImplementation.call(path, { ...params, appId: 'other' } as never, rejected.ctx), InputError);
			assert.deepStrictEqual(rejected.calls, []);

			const accepted = makeContext();

			await hostImplementation.call(path, params as never, accepted.ctx);
			assert.strictEqual(accepted.calls.length, 1);
		});
	}

	for (const [path, params] of [
		['email.sendEmail', { email: { to: 'a@b.c', subject: 'Hi' }, appId: 'other' }],
		['role.getOneByIdOrName', { idOrName: 'admin', appId: 'other' }],
		['role.getCustomRoles', { appId: 'other' }],
		['message.create', { message: MESSAGE, appId: 'other' }],
		['message.update', { message: { id: 'm1', editor: { id: 'u1' } }, appId: 'other' }],
		['message.notifyUser', { user: { id: 'u1' }, message: MESSAGE, appId: 'other' }],
		['message.notifyRoom', { room: { id: 'r1' }, message: MESSAGE, appId: 'other' }],
		['message.typing', { options: { id: 'r1', isTyping: true }, appId: 'other' }],
		['message.getById', { messageId: 'm1', appId: 'other' }],
		['message.delete', { message: MESSAGE, user: { id: 'u1' }, appId: 'other' }],
		['message.addReaction', { messageId: 'm1', userId: 'u1', reaction: ':a:', appId: 'other' }],
		['message.removeReaction', { messageId: 'm1', userId: 'u1', reaction: ':a:', appId: 'other' }],
	] as const) {
		it(`rejects an appId in the params of ${path}`, async () => {
			const { ctx, calls } = makeContext();

			await assert.rejects(hostImplementation.call(path, params, ctx), InputError);
			assert.deepStrictEqual(calls, []);
		});
	}

	describe('runtime notifications', () => {
		const cases = [
			['runtime.ready', {}, { name: 'onReady', args: [] }],
			['runtime.log', { params: ['a', 1] }, { name: 'onLog', args: [['a', 1]] }],
			['runtime.unhandledRejection', { error: 'stack' }, { name: 'onUnhandledError', args: ['unhandledRejection', 'stack'] }],
			['runtime.uncaughtException', { error: 'stack' }, { name: 'onUnhandledError', args: ['uncaughtException', 'stack'] }],
		] as const;

		for (const [path, params, expected] of cases) {
			it(`runs the hook of ${path} and sends no response`, async () => {
				const { ctx, calls } = makeContext();

				assert.strictEqual(await hostImplementation.dispatch(notification(path, params), ctx), undefined);
				assert.deepStrictEqual(calls, [expected]);
			});
		}
	});

	describe('failures', () => {
		it('answers -32000 with the name and stack of a failing handler', async () => {
			const { ctx } = makeContext({
				getCustom: () => {
					throw new Error('boom');
				},
			});

			const response = await hostImplementation.dispatch(request(1, 'role.getCustomRoles', {}), ctx);

			assert.ok(response && 'error' in response);
			assert.strictEqual(response.error.code, -32000);
			assert.strictEqual((response.error.data as { name: string }).name, 'Error');
			assert.match(String((response.error.data as { stack: string }).stack), /boom/);
		});

		it('logs the path of each call through the debug middleware', async () => {
			const { ctx, logs } = makeContext();

			await hostImplementation.call('role.getCustomRoles', {}, ctx);

			assert.ok(logs.some((line) => line.startsWith('Handling role.getCustomRoles')));
		});

		it('logs a failure and rethrows it', async () => {
			const { ctx, logs } = makeContext({
				getCustom: () => {
					throw new Error('boom');
				},
			});

			await assert.rejects(hostImplementation.call('role.getCustomRoles', {}, ctx), /boom/);
			assert.strictEqual(logs.length, 2);
			assert.match(logs[1], /^Error handling role\.getCustomRoles: Error: boom/);
		});
	});
});
