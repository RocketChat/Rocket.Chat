import * as assert from 'node:assert';
import { describe, it } from 'node:test';

import { z } from 'zod';

import { hostContract } from '../../src/contracts/hostContract';
import type { Procedure } from '../../src/rpc/contract';

const FORBIDDEN_FIELD = 'appId';

/** Every path to a field named `appId`, at any depth of a schema. */
const findFieldPaths = (schema: unknown, path: string[] = [], parents = new Set<unknown>()): string[] => {
	if (typeof schema !== 'object' || schema === null || parents.has(schema)) {
		return [];
	}

	const ancestors = new Set(parents).add(schema);

	const def = (schema as z.ZodType)._zod?.def as unknown as Record<string, unknown> | undefined;

	if (!def) {
		return [];
	}

	const found: string[] = [];

	if (def.shape && typeof def.shape === 'object') {
		for (const [key, child] of Object.entries(def.shape)) {
			if (key === FORBIDDEN_FIELD) {
				found.push([...path, key].join('.'));
			}

			found.push(...findFieldPaths(child, [...path, key], ancestors));
		}
	}

	const children = [
		def.innerType,
		def.element,
		def.valueType,
		def.keyType,
		def.catchall,
		def.left,
		def.right,
		def.in,
		def.out,
		...((def.options as unknown[]) ?? []),
		...((def.items as unknown[]) ?? []),
		def.rest,
		typeof def.getter === 'function' ? (def.getter as () => unknown)() : undefined,
	];

	for (const child of children) {
		found.push(...findFieldPaths(child, path, ancestors));
	}

	return found;
};

const procedures = Object.entries(hostContract).flatMap(([domain, procs]) =>
	Object.entries(procs as Record<string, Procedure>).map(([name, procedure]) => ({ path: `${domain}.${name}`, procedure })),
);

describe('hostContract', () => {
	it('declares the paths of the domains', () => {
		assert.deepStrictEqual(
			procedures.map(({ path }) => path),
			[
				'appResource.provideSlashCommand',
				'appResource.modifySlashCommand',
				'appResource.enableSlashCommand',
				'appResource.disableSlashCommand',
				'appResource.provideApi',
				'appResource.listApis',
				'appResource.registerProcessors',
				'appResource.registerActionButton',
				'appResource.registerExternalComponent',
				'appResource.provideVideoConfProvider',
				'appResource.registerOutboundProvider',
				'appResource.provideSetting',
				'appResource.getSettingById',
				'appResource.updateSettingValue',
				'appResource.updateSettingSelectOptions',
				'callHistory.getById',
				'callHistory.getByCallId',
				'callHistory.search',
				'cloudWorkspace.getWorkspaceToken',
				'contact.getById',
				'contact.verifyContact',
				'contact.addContactEmail',
				'email.sendEmail',
				'environmentalVariable.getValueByName',
				'environmentalVariable.isReadable',
				'environmentalVariable.isSet',
				'http.call',
				'internal.getUsernamesOfRoomById',
				'livechat.isOnline',
				'livechat.isOnlineAsync',
				'livechat.createMessage',
				'livechat.createVisitor',
				'livechat.createAndReturnVisitor',
				'livechat.findVisitors',
				'livechat.findVisitorById',
				'livechat.findVisitorByEmail',
				'livechat.findVisitorByToken',
				'livechat.findVisitorByPhoneNumber',
				'livechat.resolveVisitor',
				'livechat.transferVisitor',
				'livechat.updateVisitorExternalId',
				'livechat.createRoom',
				'livechat.closeRoom',
				'livechat.countOpenRoomsByAgentId',
				'livechat.findOpenRoomsByAgentId',
				'livechat.findRooms',
				'livechat.findDepartmentByIdOrName',
				'livechat.findDepartmentsEnabledWithAgents',
				'livechat.fetchLivechatRoomMessages',
				'livechat.setCustomFields',
				'message.create',
				'message.update',
				'message.notifyUser',
				'message.notifyRoom',
				'message.typing',
				'message.getById',
				'message.delete',
				'message.addReaction',
				'message.removeReaction',
				'moderation.report',
				'moderation.dismissReportsByMessageId',
				'moderation.dismissReportsByUserId',
				'oauthApps.create',
				'oauthApps.getById',
				'oauthApps.getByName',
				'oauthApps.update',
				'oauthApps.delete',
				'persistence.create',
				'persistence.createWithAssociations',
				'persistence.readById',
				'persistence.readByAssociations',
				'persistence.remove',
				'persistence.removeByAssociations',
				'persistence.update',
				'persistence.updateByAssociations',
				'role.getOneByIdOrName',
				'role.getCustomRoles',
				'room.create',
				'room.getById',
				'room.getByName',
				'room.getCreatorById',
				'room.getCreatorByName',
				'room.getDirectByUsernames',
				'room.getMembers',
				'room.getAllRooms',
				'room.update',
				'room.createDiscussion',
				'room.delete',
				'room.getModerators',
				'room.getOwners',
				'room.getLeaders',
				'room.getMessages',
				'room.removeUsers',
				'room.getUnreadByUser',
				'room.getUserUnreadMessageCount',
				'runtime.ready',
				'runtime.log',
				'runtime.unhandledRejection',
				'runtime.uncaughtException',
				'scheduler.scheduleOnce',
				'scheduler.scheduleRecurring',
				'scheduler.cancelJob',
				'scheduler.cancelAllJobs',
				'serverSetting.getOneById',
				'serverSetting.hideGroup',
				'serverSetting.hideSetting',
				'serverSetting.isReadableById',
				'serverSetting.updateOne',
				'serverSetting.incrementValue',
				'thread.getById',
				'uiInteraction.notifyUser',
				'upload.getById',
				'upload.getBuffer',
				'upload.createUpload',
				'user.getById',
				'user.getByUsername',
				'user.getBySipExtension',
				'user.getAppUser',
				'user.create',
				'user.update',
				'user.getUserUnreadMessageCount',
				'user.getUserRoomIds',
				'user.deleteUsersCreatedByApp',
				'user.deactivate',
				'user.setActiveState',
				'user.endActiveState',
				'videoConference.getById',
				'videoConference.create',
				'videoConference.update',
			],
		);
	});

	it('declares the runtime procedures as notifications and the others as requests', () => {
		for (const { path, procedure } of procedures) {
			assert.strictEqual(procedure.kind, path.startsWith('runtime.') ? 'notification' : 'request', path);
		}
	});

	it('declares no input field named appId', () => {
		for (const { path, procedure } of procedures) {
			assert.deepStrictEqual(findFieldPaths(procedure.input), [], `${path} declares an appId field`);
		}
	});

	describe('the appId walk', () => {
		it('finds a nested field in every kind of wrapper', () => {
			const inner = z.looseObject({ appId: z.string() });
			const schema = z.strictObject({
				optional: inner.optional(),
				nullable: z.array(inner).nullable(),
				union: z.union([z.string(), inner]),
				record: z.record(z.string(), inner),
				top: z.string(),
			});

			assert.deepStrictEqual(findFieldPaths(schema).sort(), ['nullable.appId', 'optional.appId', 'record.appId', 'union.appId']);
			assert.deepStrictEqual(findFieldPaths(z.strictObject({ appId: z.string() })), ['appId']);
		});

		it('finds a field in the rest of a tuple', () => {
			const schema = z.tuple([z.string()], z.looseObject({ appId: z.string() }));

			assert.deepStrictEqual(findFieldPaths(schema), ['appId']);
		});

		it('finds a field in the target of a lazy schema', () => {
			const schema = z.lazy(() => z.looseObject({ appId: z.string() }));

			assert.deepStrictEqual(findFieldPaths(schema), ['appId']);
		});
	});
});
