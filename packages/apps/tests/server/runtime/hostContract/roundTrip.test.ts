import * as assert from 'node:assert';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { afterEach, before, beforeEach, describe, it, mock } from 'node:test';

import type { IHttpResponse, ILivechatCreator, ILivechatUpdater } from '@rocket.chat/apps-engine/definition/accessors';
import type { IExtraRoomParams } from '@rocket.chat/apps-engine/definition/accessors/ILivechatCreator';
import type { ITypingOptions } from '@rocket.chat/apps-engine/definition/accessors/INotifier';
import { AppStatus } from '@rocket.chat/apps-engine/definition/AppStatus';
import type { IEmail } from '@rocket.chat/apps-engine/definition/email';
import type {
	IDepartment,
	ILivechatMessage,
	ILivechatRoom,
	ILivechatTransferData,
	IVisitor,
	IVisitorExternalIdentifier,
	ResolveVisitorContactData,
} from '@rocket.chat/apps-engine/definition/livechat';
import type { IMessage, IMessageRaw, Reaction } from '@rocket.chat/apps-engine/definition/messages';
import { RocketChatAssociationModel, RocketChatAssociationRecord } from '@rocket.chat/apps-engine/definition/metadata';
import type { IRole } from '@rocket.chat/apps-engine/definition/roles';
import type { IRoom, IRoomRaw } from '@rocket.chat/apps-engine/definition/rooms';
import type { GetMessagesOptions, GetRoomsFilters, GetRoomsOptions } from '@rocket.chat/apps-engine/definition/rooms/IGetMessagesOptions';
import type { ISetting } from '@rocket.chat/apps-engine/definition/settings';
import { UIKitInteractionType } from '@rocket.chat/apps-engine/definition/uikit';
import {
	formatContextualBarInteraction,
	formatErrorInteraction,
	formatModalClearInteraction,
	formatModalCloseInteraction,
	formatModalInteraction,
} from '@rocket.chat/apps-engine/definition/uikit/UIKitInteractionPayloadFormatter';
import type {
	IUIKitContextualBarViewParam,
	IUIKitModalViewParam,
} from '@rocket.chat/apps-engine/definition/uikit/UIKitInteractionResponder';
import type { IUser, IUserCreationOptions, UserType } from '@rocket.chat/apps-engine/definition/users';
import { isErrorObject, isSuccessObject, type JsonRpc } from '@rocket.chat/apps/protocol/dist/framing/jsonrpc';

import { AppObjectRegistry } from '../../../../base-runtime/src/AppObjectRegistry';
import { MessageBuilder } from '../../../../base-runtime/src/lib/accessors/builders/MessageBuilder';
import { RoomBuilder } from '../../../../base-runtime/src/lib/accessors/builders/RoomBuilder';
import { UserBuilder } from '../../../../base-runtime/src/lib/accessors/builders/UserBuilder';
import { EnvironmentalVariableRead } from '../../../../base-runtime/src/lib/accessors/environment/EnvironmentalVariableRead';
import { ServerSettingRead } from '../../../../base-runtime/src/lib/accessors/environment/ServerSettingRead';
import { ServerSettingsModify } from '../../../../base-runtime/src/lib/accessors/environment/ServerSettingsModify';
import { ServerSettingUpdater } from '../../../../base-runtime/src/lib/accessors/environment/ServerSettingUpdater';
import { HttpExtend } from '../../../../base-runtime/src/lib/accessors/extenders/HttpExtender';
import { MessageExtender } from '../../../../base-runtime/src/lib/accessors/extenders/MessageExtender';
import { RoomExtender } from '../../../../base-runtime/src/lib/accessors/extenders/RoomExtender';
import { Http } from '../../../../base-runtime/src/lib/accessors/http';
import { AppAccessors } from '../../../../base-runtime/src/lib/accessors/mod';
import { EmailCreator } from '../../../../base-runtime/src/lib/accessors/modify/EmailCreator';
import { MessageUpdater } from '../../../../base-runtime/src/lib/accessors/modify/MessageUpdater';
import { ModerationModify } from '../../../../base-runtime/src/lib/accessors/modify/ModerationModify';
import { ModifyCreator } from '../../../../base-runtime/src/lib/accessors/modify/ModifyCreator';
import { ModifyDeleter } from '../../../../base-runtime/src/lib/accessors/modify/ModifyDeleter';
import { ModifyExtender } from '../../../../base-runtime/src/lib/accessors/modify/ModifyExtender';
import { ModifyUpdater } from '../../../../base-runtime/src/lib/accessors/modify/ModifyUpdater';
import { OAuthAppsModify } from '../../../../base-runtime/src/lib/accessors/modify/OAuthAppsModify';
import { SchedulerModify } from '../../../../base-runtime/src/lib/accessors/modify/SchedulerModify';
import { UIController } from '../../../../base-runtime/src/lib/accessors/modify/UIController';
import { Notifier } from '../../../../base-runtime/src/lib/accessors/notifier';
import { Persistence } from '../../../../base-runtime/src/lib/accessors/Persistence';
import { CallHistoryRead } from '../../../../base-runtime/src/lib/accessors/read/CallHistoryRead';
import { CloudWorkspaceRead } from '../../../../base-runtime/src/lib/accessors/read/CloudWorkspaceRead';
import { ContactRead } from '../../../../base-runtime/src/lib/accessors/read/ContactRead';
import { LivechatRead } from '../../../../base-runtime/src/lib/accessors/read/LivechatRead';
import { MessageRead } from '../../../../base-runtime/src/lib/accessors/read/MessageRead';
import { OAuthAppsReader } from '../../../../base-runtime/src/lib/accessors/read/OAuthAppsReader';
import { PersistenceRead } from '../../../../base-runtime/src/lib/accessors/read/PersistenceRead';
import { RoleRead } from '../../../../base-runtime/src/lib/accessors/read/RoleRead';
import { RoomRead } from '../../../../base-runtime/src/lib/accessors/read/RoomRead';
import { ThreadRead } from '../../../../base-runtime/src/lib/accessors/read/ThreadRead';
import { UploadRead } from '../../../../base-runtime/src/lib/accessors/read/UploadRead';
import { UserRead } from '../../../../base-runtime/src/lib/accessors/read/UserRead';
import { VideoConferenceRead } from '../../../../base-runtime/src/lib/accessors/read/VideoConferenceRead';
import { bridgeCall } from '../../../../base-runtime/src/lib/bridges/bridgeCall';
import { createHostClient } from '../../../../base-runtime/src/lib/host';
import * as Messenger from '../../../../base-runtime/src/lib/messenger';
import createRoom from '../../../../base-runtime/src/lib/roomFactory';
import { UIHelper } from '../../../../base-runtime/src/lib/UIHelper';
import { startMainLoop } from '../../../../base-runtime/src/mainLoop';
import registerErrorListeners from '../../../../node-runtime/src/error-handlers';
import { hostContract } from '../../../../protocol/src/contracts/hostContract';
import type { Procedure } from '../../../../protocol/src/rpc/contract';
import type { AppManager } from '../../../../src/server/AppManager';
import { AppResourceBridge } from '../../../../src/server/bridges/AppResourceBridge';
import { CallHistoryBridge } from '../../../../src/server/bridges/CallHistoryBridge';
import { CloudWorkspaceBridge } from '../../../../src/server/bridges/CloudWorkspaceBridge';
import { ContactBridge } from '../../../../src/server/bridges/ContactBridge';
import { EmailBridge } from '../../../../src/server/bridges/EmailBridge';
import { EnvironmentalVariableBridge } from '../../../../src/server/bridges/EnvironmentalVariableBridge';
import { HttpBridge, type IHttpBridgeRequestInfo } from '../../../../src/server/bridges/HttpBridge';
import { InternalBridge } from '../../../../src/server/bridges/InternalBridge';
import { LivechatBridge } from '../../../../src/server/bridges/LivechatBridge';
import type { ITypingDescriptor } from '../../../../src/server/bridges/MessageBridge';
import { MessageBridge } from '../../../../src/server/bridges/MessageBridge';
import { ModerationBridge } from '../../../../src/server/bridges/ModerationBridge';
import { OAuthAppsBridge } from '../../../../src/server/bridges/OAuthAppsBridge';
import { PersistenceBridge } from '../../../../src/server/bridges/PersistenceBridge';
import { RoleBridge } from '../../../../src/server/bridges/RoleBridge';
import { RoomBridge } from '../../../../src/server/bridges/RoomBridge';
import { SchedulerBridge } from '../../../../src/server/bridges/SchedulerBridge';
import { ServerSettingBridge } from '../../../../src/server/bridges/ServerSettingBridge';
import { ThreadBridge } from '../../../../src/server/bridges/ThreadBridge';
import { UiInteractionBridge } from '../../../../src/server/bridges/UiInteractionBridge';
import { UploadBridge } from '../../../../src/server/bridges/UploadBridge';
import { UserBridge } from '../../../../src/server/bridges/UserBridge';
import { VideoConferenceBridge } from '../../../../src/server/bridges/VideoConferenceBridge';
import type { IParseAppPackageResult } from '../../../../src/server/compiler';
import { AppPermissionManager } from '../../../../src/server/managers/AppPermissionManager';
import { AppPermissions } from '../../../../src/server/permissions/AppPermissions';
import { NodeRuntimeSubprocessController } from '../../../../src/server/runtime/node/AppsEngineNodeRuntime';
import type { IAppStorageItem } from '../../../../src/server/storage';
import { TestInfastructureSetup } from '../../../test-data/utilities';

type StubCall = { bridge: string; method: string; args: unknown[] };

/** Replaces only the abstract methods, so the real `do*` methods run their permission checks. */
class RecordingEmailBridge extends EmailBridge {
	public readonly calls: StubCall[] = [];

	protected async sendEmail(...args: [IEmail, string]): Promise<void> {
		this.calls.push({ bridge: 'email', method: 'sendEmail', args });
	}
}

const USER = { id: 'u1', username: 'user', name: 'User' } as IUser;
const ROOM = { id: 'r1' } as IRoom;
const MESSAGE = { id: 'm1', room: ROOM, sender: USER, text: 'hi' } as IMessage;

class RecordingMessageBridge extends MessageBridge {
	public readonly calls: StubCall[] = [];

	protected async create(...args: [IMessage, string]): Promise<string> {
		this.calls.push({ bridge: 'message', method: 'create', args });

		return 'created-id';
	}

	protected async update(...args: [IMessage, string]): Promise<void> {
		this.calls.push({ bridge: 'message', method: 'update', args });
	}

	protected async notifyUser(...args: [IUser, IMessage, string]): Promise<void> {
		this.calls.push({ bridge: 'message', method: 'notifyUser', args });
	}

	protected async notifyRoom(...args: [IRoom, IMessage, string]): Promise<void> {
		this.calls.push({ bridge: 'message', method: 'notifyRoom', args });
	}

	protected async typing(...args: [ITypingDescriptor, string]): Promise<void> {
		this.calls.push({ bridge: 'message', method: 'typing', args });
	}

	protected async getById(...args: [string, string]): Promise<IMessage> {
		this.calls.push({ bridge: 'message', method: 'getById', args });

		return MESSAGE;
	}

	protected async delete(...args: [IMessage, IUser, string]): Promise<void> {
		this.calls.push({ bridge: 'message', method: 'delete', args });
	}

	protected async addReaction(...args: [string, string, Reaction]): Promise<void> {
		this.calls.push({ bridge: 'message', method: 'addReaction', args });
	}

	protected async removeReaction(...args: [string, string, Reaction]): Promise<void> {
		this.calls.push({ bridge: 'message', method: 'removeReaction', args });
	}
}

const ROOM_RAW = { id: 'r1' } as unknown as IRoomRaw;
const MESSAGE_RAW = { id: 'm1' } as unknown as IMessageRaw;

class RecordingRoomBridge extends RoomBridge {
	public readonly calls: StubCall[] = [];

	protected async create(...args: [IRoom, string[], string]): Promise<string> {
		this.calls.push({ bridge: 'room', method: 'create', args });

		return 'created-room-id';
	}

	protected async getById(...args: [string, string]): Promise<IRoom> {
		this.calls.push({ bridge: 'room', method: 'getById', args });

		return { ...ROOM };
	}

	protected async getByName(...args: [string, string]): Promise<IRoom> {
		this.calls.push({ bridge: 'room', method: 'getByName', args });

		return { ...ROOM };
	}

	protected async getCreatorById(...args: [string, string]): Promise<IUser> {
		this.calls.push({ bridge: 'room', method: 'getCreatorById', args });

		return USER;
	}

	protected async getCreatorByName(...args: [string, string]): Promise<IUser> {
		this.calls.push({ bridge: 'room', method: 'getCreatorByName', args });

		return USER;
	}

	protected async getDirectByUsernames(...args: [string[], string]): Promise<IRoom> {
		this.calls.push({ bridge: 'room', method: 'getDirectByUsernames', args });

		return { ...ROOM };
	}

	protected async getMembers(...args: [string, string]): Promise<IUser[]> {
		this.calls.push({ bridge: 'room', method: 'getMembers', args });

		return [USER];
	}

	protected async getAllRooms(...args: [GetRoomsFilters, GetRoomsOptions, string]): Promise<IRoomRaw[]> {
		this.calls.push({ bridge: 'room', method: 'getAllRooms', args });

		return [ROOM_RAW];
	}

	protected async update(...args: [IRoom, string[], string]): Promise<void> {
		this.calls.push({ bridge: 'room', method: 'update', args });
	}

	protected async createDiscussion(...args: [IRoom, IMessage | undefined, string | undefined, string[], string]): Promise<string> {
		this.calls.push({ bridge: 'room', method: 'createDiscussion', args });

		return 'created-discussion-id';
	}

	protected async delete(...args: [string, string]): Promise<void> {
		this.calls.push({ bridge: 'room', method: 'delete', args });
	}

	protected async getModerators(...args: [string, string]): Promise<IUser[]> {
		this.calls.push({ bridge: 'room', method: 'getModerators', args });

		return [USER];
	}

	protected async getOwners(...args: [string, string]): Promise<IUser[]> {
		this.calls.push({ bridge: 'room', method: 'getOwners', args });

		return [USER];
	}

	protected async getLeaders(...args: [string, string]): Promise<IUser[]> {
		this.calls.push({ bridge: 'room', method: 'getLeaders', args });

		return [USER];
	}

	protected async getMessages(...args: [string, GetMessagesOptions, string]): Promise<IMessageRaw[]> {
		this.calls.push({ bridge: 'room', method: 'getMessages', args });

		return [MESSAGE_RAW];
	}

	protected async removeUsers(...args: [string, string[], string]): Promise<void> {
		this.calls.push({ bridge: 'room', method: 'removeUsers', args });
	}

	protected async getUnreadByUser(...args: [string, string, GetMessagesOptions, string]): Promise<IMessageRaw[]> {
		this.calls.push({ bridge: 'room', method: 'getUnreadByUser', args });

		return [MESSAGE_RAW];
	}

	protected async getUserUnreadMessageCount(...args: [string, string, string]): Promise<number> {
		this.calls.push({ bridge: 'room', method: 'getUserUnreadMessageCount', args });

		return 3;
	}
}

class RecordingUserBridge extends UserBridge {
	public readonly calls: StubCall[] = [];

	protected async getById(...args: [string, string]): Promise<IUser> {
		this.calls.push({ bridge: 'user', method: 'getById', args });

		return USER;
	}

	protected async getByUsername(...args: [string, string]): Promise<IUser> {
		this.calls.push({ bridge: 'user', method: 'getByUsername', args });

		return USER;
	}

	protected async getBySipExtension(...args: [string, string]): Promise<IUser | undefined> {
		this.calls.push({ bridge: 'user', method: 'getBySipExtension', args });

		return USER;
	}

	protected async getAppUser(...args: [string | undefined]): Promise<IUser | undefined> {
		this.calls.push({ bridge: 'user', method: 'getAppUser', args });

		return USER;
	}

	protected async getActiveUserCount(): Promise<number> {
		throw new Error('no accessor reads the active user count');
	}

	protected async getUserUnreadMessageCount(...args: [string, string]): Promise<number> {
		this.calls.push({ bridge: 'user', method: 'getUserUnreadMessageCount', args });

		return 4;
	}

	protected async getUserRoomIds(...args: [string, string]): Promise<string[]> {
		this.calls.push({ bridge: 'user', method: 'getUserRoomIds', args });

		return ['r1'];
	}

	protected async create(...args: [Partial<IUser>, string, IUserCreationOptions | undefined]): Promise<string> {
		this.calls.push({ bridge: 'user', method: 'create', args });

		return 'created-user-id';
	}

	protected async remove(): Promise<boolean> {
		throw new Error('no accessor removes a user');
	}

	protected async update(...args: [IUser, Partial<IUser>, string]): Promise<boolean> {
		this.calls.push({ bridge: 'user', method: 'update', args });

		return true;
	}

	protected async deleteUsersCreatedByApp(...args: [string, UserType.APP | UserType.BOT]): Promise<boolean> {
		this.calls.push({ bridge: 'user', method: 'deleteUsersCreatedByApp', args });

		return true;
	}

	protected async deactivate(...args: [string, boolean, string]): Promise<boolean> {
		this.calls.push({ bridge: 'user', method: 'deactivate', args });

		return true;
	}

	protected async setActiveState(
		...args: [string, Pick<IUser, 'statusDefault' | 'statusSource' | 'statusText' | 'statusExpiresAt' | 'statusId'>, string]
	) {
		this.calls.push({ bridge: 'user', method: 'setActiveState', args });
	}

	protected async endActiveState(...args: [string, string, string | undefined]): Promise<void> {
		this.calls.push({ bridge: 'user', method: 'endActiveState', args });
	}
}

const VISITOR = { id: 'v1', token: 'tok', username: 'visitor', name: 'Visitor' } as IVisitor;
const LIVECHAT_ROOM = { id: 'lr1', type: 'l', visitor: VISITOR } as unknown as ILivechatRoom;
const HOST_VISITOR = {
	id: 'v1',
	token: 'tok',
	username: 'visitor',
	name: 'Visitor',
	phone: null,
	visitorEmails: null,
	status: 'online',
	livechatData: {},
	_unmappedProperties_: {},
} as unknown as IVisitor;
const HOST_LIVECHAT_ROOM = { id: 'lr1', type: 'l', visitor: HOST_VISITOR } as unknown as ILivechatRoom;
const VISITOR_WITHOUT_TOKEN = { id: 'v1', username: 'visitor', name: 'Visitor' } as IVisitor;
const DEPARTMENT = { id: 'd1', name: 'Sales' } as IDepartment;
const EXTERNAL_ID = { entityId: 'e1', metadata: { username: '@v' } };

class RecordingLivechatBridge extends LivechatBridge {
	public readonly calls: StubCall[] = [];

	private record(method: string, args: unknown[]) {
		this.calls.push({ bridge: 'livechat', method, args });
	}

	protected isOnline(...args: [string | undefined, string | undefined]): boolean {
		this.record('isOnline', args);

		return true;
	}

	protected async isOnlineAsync(...args: [string | undefined, string | undefined]): Promise<boolean> {
		this.record('isOnlineAsync', args);

		return true;
	}

	protected async createMessage(...args: [ILivechatMessage, string]): Promise<string> {
		this.record('createMessage', args);

		return 'created-livechat-message-id';
	}

	protected async getMessageById(): Promise<ILivechatMessage> {
		throw new Error('no accessor reads a livechat message by id');
	}

	protected async updateMessage(): Promise<void> {
		throw new Error('no accessor updates a livechat message');
	}

	protected async createVisitor(...args: [IVisitor, string]): Promise<string> {
		this.record('createVisitor', args);

		return 'created-visitor-id';
	}

	protected async createAndReturnVisitor(...args: [IVisitor, string]): Promise<IVisitor | undefined> {
		this.record('createAndReturnVisitor', args);

		return { ...VISITOR };
	}

	protected async findVisitors(...args: [object, string]): Promise<IVisitor[]> {
		this.record('findVisitors', args);

		return [{ ...VISITOR }];
	}

	protected async findVisitorById(...args: [string, string]): Promise<IVisitor | undefined> {
		this.record('findVisitorById', args);

		return { ...VISITOR };
	}

	protected async findVisitorByEmail(...args: [string, string]): Promise<IVisitor | undefined> {
		this.record('findVisitorByEmail', args);

		return { ...VISITOR };
	}

	protected async findVisitorByToken(...args: [string, string]): Promise<IVisitor | undefined> {
		this.record('findVisitorByToken', args);

		return { ...VISITOR };
	}

	protected async findVisitorByPhoneNumber(...args: [string, string]): Promise<IVisitor | undefined> {
		this.record('findVisitorByPhoneNumber', args);

		return { ...VISITOR };
	}

	protected async resolveVisitor(...args: [Omit<IVisitorExternalIdentifier, 'appId'>, ResolveVisitorContactData | undefined, string]) {
		this.record('resolveVisitor', args);

		return { ...VISITOR };
	}

	protected async transferVisitor(...args: [IVisitor, ILivechatTransferData, string]): Promise<boolean> {
		this.record('transferVisitor', args);

		return true;
	}

	protected async updateVisitorExternalId(...args: [string, Omit<IVisitorExternalIdentifier, 'appId'>, string]) {
		this.record('updateVisitorExternalId', args);

		return { ...VISITOR };
	}

	protected async createRoom(...args: [IVisitor, IUser, string, IExtraRoomParams | undefined]): Promise<ILivechatRoom> {
		this.record('createRoom', args);

		return { ...LIVECHAT_ROOM };
	}

	protected async closeRoom(...args: [ILivechatRoom, string, IUser | undefined, string]): Promise<boolean> {
		this.record('closeRoom', args);

		return true;
	}

	protected async countOpenRoomsByAgentId(...args: [string, string]): Promise<number> {
		this.record('countOpenRoomsByAgentId', args);

		return 2;
	}

	protected async findOpenRoomsByAgentId(...args: [string, string]): Promise<ILivechatRoom[]> {
		this.record('findOpenRoomsByAgentId', args);

		return [{ ...LIVECHAT_ROOM }];
	}

	protected async findRooms(...args: [IVisitor, string | null, string]): Promise<ILivechatRoom[]> {
		this.record('findRooms', args);

		return [{ ...LIVECHAT_ROOM }];
	}

	protected async findDepartmentByIdOrName(...args: [string, string]): Promise<IDepartment | undefined> {
		this.record('findDepartmentByIdOrName', args);

		return { ...DEPARTMENT };
	}

	protected async findDepartmentsEnabledWithAgents(...args: [string]): Promise<IDepartment[]> {
		this.record('findDepartmentsEnabledWithAgents', args);

		return [{ ...DEPARTMENT }];
	}

	protected async _fetchLivechatRoomMessages(...args: [string, string]): Promise<IMessage[]> {
		this.record('_fetchLivechatRoomMessages', args);

		return [{ ...MESSAGE }];
	}

	protected async setCustomFields(...args: [{ token: string; key: string; value: string; overwrite: boolean }, string]): Promise<number> {
		this.record('setCustomFields', args);

		return 1;
	}
}

const ROLE: IRole = { id: 'admin', name: 'admin', description: 'the admin role' };

class RecordingRoleBridge extends RoleBridge {
	public readonly calls: StubCall[] = [];

	protected async getOneByIdOrName(...args: [string, string]): Promise<IRole | null> {
		this.calls.push({ bridge: 'role', method: 'getOneByIdOrName', args });

		return ROLE;
	}

	protected async getCustomRoles(...args: [string]): Promise<IRole[]> {
		this.calls.push({ bridge: 'role', method: 'getCustomRoles', args });

		return [ROLE];
	}
}

const HTTP_RESPONSE = { statusCode: 200, content: 'ok' } as IHttpResponse;

class RecordingHttpBridge extends HttpBridge {
	public readonly calls: StubCall[] = [];

	protected async call(...args: [IHttpBridgeRequestInfo]): Promise<IHttpResponse> {
		this.calls.push({ bridge: 'http', method: 'call', args });

		return HTTP_RESPONSE;
	}
}

class RecordingModerationBridge extends ModerationBridge {
	public readonly calls: StubCall[] = [];

	protected async report(...args: [string, string, string, string]): Promise<void> {
		this.calls.push({ bridge: 'moderation', method: 'report', args });
	}

	protected async dismissReportsByMessageId(...args: [string, string, string, string]): Promise<void> {
		this.calls.push({ bridge: 'moderation', method: 'dismissReportsByMessageId', args });
	}

	protected async dismissReportsByUserId(...args: [string, string, string, string]): Promise<void> {
		this.calls.push({ bridge: 'moderation', method: 'dismissReportsByUserId', args });
	}
}

const API_ENDPOINT = { path: 'hello', computedPath: '/api/apps/public/a/hello', methods: ['get'], examples: {} };
const APP_SETTING = {
	id: 's1',
	type: 'string',
	packageValue: 'p',
	value: 'v',
	required: false,
	public: false,
	i18nLabel: 'S',
} as unknown as ISetting;

/**
 * The managers behind the app resource bridge, which has no abstract method: each manager call is a stub call,
 * and the storage item of the app records the settings that the bridge writes.
 */
class RecordingAppResourceManager {
	public readonly calls: StubCall[] = [];

	private readonly settings: Record<string, ISetting>;

	constructor() {
		const { calls } = this;

		this.settings = new Proxy<Record<string, ISetting>>(
			{ s1: { ...APP_SETTING } },
			{
				set(target, key, value) {
					calls.push({ bridge: 'appResource', method: 'storageItem.settings.set', args: [key, structuredClone(value)] });
					target[key as string] = value;

					return true;
				},
			},
		);
	}

	private recorder(manager: string, methods: Record<string, unknown>) {
		return Object.fromEntries(
			Object.entries(methods).map(([method, result]) => [
				method,
				(...args: unknown[]) => {
					this.calls.push({ bridge: 'appResource', method: `${manager}.${method}`, args });

					return result;
				},
			]),
		);
	}

	public getCommandManager() {
		return this.recorder('commandManager', {
			addCommand: undefined,
			modifyCommand: undefined,
			enableCommand: undefined,
			disableCommand: undefined,
		});
	}

	public getApiManager() {
		return this.recorder('apiManager', { addApi: undefined, listApis: [API_ENDPOINT] });
	}

	public getSchedulerManager() {
		return this.recorder('schedulerManager', { registerProcessors: ['job-1'] });
	}

	public getUIActionButtonManager() {
		return this.recorder('uiActionButtonManager', { registerActionButton: true });
	}

	public getExternalComponentManager() {
		return this.recorder('externalComponentManager', { addExternalComponent: undefined });
	}

	public getVideoConfProviderManager() {
		return this.recorder('videoConfProviderManager', { addProvider: undefined });
	}

	public getOutboundCommunicationProviderManager() {
		return this.recorder('outboundCommunicationProviderManager', { addProvider: undefined });
	}

	public getSettingsManager() {
		return this.recorder('settingsManager', { getAppSetting: { ...APP_SETTING }, updateAppSetting: undefined });
	}

	public getOneById(...args: [string]) {
		this.calls.push({ bridge: 'appResource', method: 'getOneById', args });

		return { getStorageItem: () => ({ settings: this.settings }) };
	}
}

/**
 * A stub of a bridge class: each abstract method named in `answers` records its call under `bridge` and
 * answers with the value given for it, and the real `do*` methods run their permission checks.
 */
const recordingBridge = <B extends object>(Base: abstract new () => B, bridge: string, answers: Record<string, unknown>) => {
	const calls: StubCall[] = [];
	const Stub = class extends (Base as unknown as new () => object) {};

	for (const [method, answer] of Object.entries(answers)) {
		Object.defineProperty(Stub.prototype, method, {
			value: async (...args: unknown[]) => {
				calls.push({ bridge, method, args });

				return answer;
			},
		});
	}

	return Object.assign(new Stub() as B, { calls });
};

const RECORD = { id: 'rec1', a: 1 };
const CALL_HISTORY_ITEM = { _id: 'h1', callId: 'c1', uid: 'u1', direction: 'inbound', ts: new Date(0) };
const CONTACT = { _id: 'ct1', name: 'Contact', emails: [{ address: 'a@b.c' }], phones: [], createdAt: new Date(0) };
const VERIFY_CONTACT = { contactId: 'ct1', field: 'email', value: 'a@b.c', visitorId: 'v1', roomId: 'r1' };
const UI_USER = { id: 'u1', username: 'user1' } as never;
const UI_VIEW = (type: 'modal' | 'contextualBar') =>
	({
		id: 'view1',
		type,
		title: { type: 'plain_text', text: 'Title' },
		blocks: [{ type: 'section', blockId: 'b1', text: { type: 'plain_text', text: 'Hi' } }],
	}) as never;
const UPLOAD = { id: 'up1', name: 'f.txt', size: 3, type: 'text/plain', room: { id: 'r1' } };
const CALL = {
	_id: 'c1',
	type: 'videoconference',
	rid: 'r1',
	status: 1,
	providerName: 'jitsi',
	createdBy: { _id: 'u1', username: 'user1' },
	createdAt: new Date(0),
	_updatedAt: new Date(0),
	users: [],
	messages: {},
};
const NEW_CALL = { rid: 'r1', providerName: 'jitsi', createdBy: 'u1', title: 'Call', providerData: { a: 1 } };
const OAUTH_APP = { name: 'app', active: true, redirectUri: 'https://app/callback' };
const STORED_OAUTH_APP = { ...OAUTH_APP, id: 'o1', createdBy: { id: 'u1', username: 'app.bot' } };
const SERVER_SETTING = { id: 'Site_Name', type: 'string', packageValue: 'Rocket.Chat', value: 'Chat' } as unknown as ISetting;

/** A recording stub for each bridge of the other domains, by the name of its getter on the bridges of the manager. */
const OTHER_RECORDERS = {
	getHttpBridge: () => new RecordingHttpBridge(),
	getModerationBridge: () => new RecordingModerationBridge(),
	getCallHistoryBridge: () =>
		recordingBridge(CallHistoryBridge, 'callHistory', {
			getById: CALL_HISTORY_ITEM,
			getByCallId: CALL_HISTORY_ITEM,
			search: { items: [CALL_HISTORY_ITEM], total: 1 },
		}),
	getCloudWorkspaceBridge: () =>
		recordingBridge(CloudWorkspaceBridge, 'cloudWorkspace', {
			getWorkspaceToken: { token: 'tok', expiresAt: new Date(0) },
		}),
	getContactBridge: () =>
		recordingBridge(ContactBridge, 'contact', {
			getById: CONTACT,
			verifyContact: undefined,
			addContactEmail: CONTACT,
		}),
	getEnvironmentalVariableBridge: () =>
		recordingBridge(EnvironmentalVariableBridge, 'environmentalVariable', {
			getValueByName: 'production',
			isReadable: true,
			isSet: true,
		}),
	getInternalBridge: () => recordingBridge(InternalBridge, 'internal', { getUsernamesOfRoomById: ['user1', 'user2'] }),
	getThreadBridge: () =>
		recordingBridge(ThreadBridge, 'thread', {
			getById: [
				{ id: 'm1', text: 'first', room: { id: 'r1' }, sender: { id: 'u1' } },
				{ id: 'm2', text: 'reply', threadId: 'm1', room: { id: 'r1' }, sender: { id: 'u2' } },
			],
		}),
	getUiInteractionBridge: () => recordingBridge(UiInteractionBridge, 'uiInteraction', { notifyUser: undefined }),
	getUploadBridge: () =>
		recordingBridge(UploadBridge, 'upload', {
			getById: UPLOAD,
			getBuffer: Buffer.from('abc'),
			createUpload: UPLOAD,
		}),
	getVideoConferenceBridge: () =>
		recordingBridge(VideoConferenceBridge, 'videoConference', {
			getById: CALL,
			create: 'c1',
			update: undefined,
		}),
	getOAuthAppsBridge: () =>
		recordingBridge(OAuthAppsBridge, 'oauthApps', {
			create: 'o1',
			getById: STORED_OAUTH_APP,
			getByName: [STORED_OAUTH_APP],
			update: undefined,
			delete: undefined,
		}),
	getSchedulerBridge: () =>
		recordingBridge(SchedulerBridge, 'scheduler', {
			scheduleOnce: 'agenda-1',
			scheduleRecurring: 'agenda-2',
			cancelJob: undefined,
			cancelAllJobs: undefined,
		}),
	getServerSettingBridge: () =>
		recordingBridge(ServerSettingBridge, 'serverSetting', {
			getOneById: SERVER_SETTING,
			hideGroup: undefined,
			hideSetting: undefined,
			isReadableById: true,
			updateOne: undefined,
			incrementValue: undefined,
		}),
	getPersistenceBridge: () =>
		recordingBridge(PersistenceBridge, 'persistence', {
			create: 'rec1',
			createWithAssociations: 'rec1',
			readById: RECORD,
			readByAssociations: [RECORD],
			remove: RECORD,
			removeByAssociations: [RECORD],
			update: 'rec1',
			updateByAssociations: 'rec1',
		}),
};

/**
 * The emission of the accessors before they moved to the host client, copied from the deleted code.
 * Each domain that moves to the contract adds the bridgeCall lines it deletes from its accessors,
 * and E replaces the table with recorded fixtures.
 */
const legacyEmitters = {
	'role.getOneByIdOrName': (send: typeof Messenger.sendRequest, idOrName: string) =>
		bridgeCall(send, 'getRoleBridge', 'doGetOneByIdOrName', idOrName, 'APP_ID'),
	'role.getCustomRoles': (send: typeof Messenger.sendRequest) => bridgeCall(send, 'getRoleBridge', 'doGetCustomRoles', 'APP_ID'),
	'email.sendEmail': async (send: typeof Messenger.sendRequest, email: IEmail) => {
		await bridgeCall(send, 'getEmailBridge', 'doSendEmail', email, 'APP_ID');
	},
	'message.create': (send: typeof Messenger.sendRequest, message: IMessage) =>
		bridgeCall(send, 'getMessageBridge', 'doCreate', message, 'APP_ID'),
	'message.update': async (send: typeof Messenger.sendRequest, message: Partial<IMessage>) => {
		await bridgeCall(send, 'getMessageBridge', 'doUpdate', message, 'APP_ID');
	},
	'message.notifyUser': async (send: typeof Messenger.sendRequest, user: IUser, message: IMessage) => {
		await bridgeCall(send, 'getMessageBridge', 'doNotifyUser', user, message, 'APP_ID');
	},
	'message.notifyRoom': async (send: typeof Messenger.sendRequest, room: IRoom, message: IMessage) => {
		await bridgeCall(send, 'getMessageBridge', 'doNotifyRoom', room, message, 'APP_ID');
	},
	'message.typing': async (send: typeof Messenger.sendRequest, options: ITypingOptions, isTyping: boolean) => {
		await bridgeCall(send, 'getMessageBridge', 'doTyping', { ...options, isTyping }, 'APP_ID');
	},
	'message.getById': (send: typeof Messenger.sendRequest, messageId: string) =>
		bridgeCall(send, 'getMessageBridge', 'doGetById', messageId, 'APP_ID'),
	'message.delete': async (send: typeof Messenger.sendRequest, message: IMessage, user: IUser) => {
		await bridgeCall(send, 'getMessageBridge', 'doDelete', message, user, 'APP_ID');
	},
	'message.addReaction': async (send: typeof Messenger.sendRequest, messageId: string, userId: string, reaction: Reaction) => {
		await bridgeCall(send, 'getMessageBridge', 'doAddReaction', messageId, userId, reaction, 'APP_ID');
	},
	'message.removeReaction': async (send: typeof Messenger.sendRequest, messageId: string, userId: string, reaction: Reaction) => {
		await bridgeCall(send, 'getMessageBridge', 'doRemoveReaction', messageId, userId, reaction, 'APP_ID');
	},
	'room.create': async (send: typeof Messenger.sendRequest, room: IRoom, members: string[]) =>
		String(await bridgeCall(send, 'getRoomBridge', 'doCreate', room, members, 'APP_ID')),
	'room.getById': (send: typeof Messenger.sendRequest, roomId: string) => bridgeCall(send, 'getRoomBridge', 'doGetById', roomId, 'APP_ID'),
	'room.getByName': (send: typeof Messenger.sendRequest, roomName: string) =>
		bridgeCall(send, 'getRoomBridge', 'doGetByName', roomName, 'APP_ID'),
	'room.getCreatorById': (send: typeof Messenger.sendRequest, roomId: string) =>
		bridgeCall(send, 'getRoomBridge', 'doGetCreatorById', roomId, 'APP_ID'),
	'room.getCreatorByName': (send: typeof Messenger.sendRequest, roomName: string) =>
		bridgeCall(send, 'getRoomBridge', 'doGetCreatorByName', roomName, 'APP_ID'),
	'room.getDirectByUsernames': (send: typeof Messenger.sendRequest, usernames: string[]) =>
		bridgeCall(send, 'getRoomBridge', 'doGetDirectByUsernames', usernames, 'APP_ID'),
	'room.getMembers': (send: typeof Messenger.sendRequest, roomId: string) =>
		bridgeCall(send, 'getRoomBridge', 'doGetMembers', roomId, 'APP_ID'),
	'room.getAllRooms': (send: typeof Messenger.sendRequest, filters: GetRoomsFilters, options: GetRoomsOptions) =>
		bridgeCall(send, 'getRoomBridge', 'doGetAllRooms', filters, options, 'APP_ID'),
	'room.update': async (send: typeof Messenger.sendRequest, room: Partial<IRoom>, members: string[]) => {
		await bridgeCall(send, 'getRoomBridge', 'doUpdate', room, members, 'APP_ID');
	},
	'room.createDiscussion': async (
		send: typeof Messenger.sendRequest,
		room: Partial<IRoom>,
		parentMessage: IMessage | undefined,
		reply: string | undefined,
		members: string[],
	) => String(await bridgeCall(send, 'getRoomBridge', 'doCreateDiscussion', room, parentMessage, reply, members, 'APP_ID')),
	'room.delete': async (send: typeof Messenger.sendRequest, room: string) => {
		await bridgeCall(send, 'getRoomBridge', 'doDelete', room, 'APP_ID');
	},
	'room.getModerators': (send: typeof Messenger.sendRequest, roomId: string) =>
		bridgeCall(send, 'getRoomBridge', 'doGetModerators', roomId, 'APP_ID'),
	'room.getOwners': (send: typeof Messenger.sendRequest, roomId: string) =>
		bridgeCall(send, 'getRoomBridge', 'doGetOwners', roomId, 'APP_ID'),
	'room.getLeaders': (send: typeof Messenger.sendRequest, roomId: string) =>
		bridgeCall(send, 'getRoomBridge', 'doGetLeaders', roomId, 'APP_ID'),
	'room.getMessages': (send: typeof Messenger.sendRequest, roomId: string, options: Partial<GetMessagesOptions>) =>
		bridgeCall(send, 'getRoomBridge', 'doGetMessages', roomId, options, 'APP_ID'),
	'room.removeUsers': (send: typeof Messenger.sendRequest, roomId: string, usernames: string[]) =>
		bridgeCall(send, 'getRoomBridge', 'doRemoveUsers', roomId, usernames, 'APP_ID'),
	'room.getUnreadByUser': (send: typeof Messenger.sendRequest, roomId: string, uid: string, options: GetMessagesOptions) =>
		bridgeCall(send, 'getRoomBridge', 'doGetUnreadByUser', roomId, uid, options, 'APP_ID'),
	'room.getUserUnreadMessageCount': (send: typeof Messenger.sendRequest, roomId: string, uid: string) =>
		bridgeCall(send, 'getRoomBridge', 'doGetUserUnreadMessageCount', roomId, uid, 'APP_ID'),
	'user.getById': (send: typeof Messenger.sendRequest, id: string) => bridgeCall(send, 'getUserBridge', 'doGetById', id, 'APP_ID'),
	'user.getByUsername': (send: typeof Messenger.sendRequest, username: string) =>
		bridgeCall(send, 'getUserBridge', 'doGetByUsername', username, 'APP_ID'),
	'user.getBySipExtension': (send: typeof Messenger.sendRequest, extension: string) =>
		bridgeCall(send, 'getUserBridge', 'doGetBySipExtension', extension, 'APP_ID'),
	'user.getAppUser': (send: typeof Messenger.sendRequest, appId = 'APP_ID') => bridgeCall(send, 'getUserBridge', 'doGetAppUser', appId),
	'user.create': async (send: typeof Messenger.sendRequest, user: Partial<IUser>) =>
		String(await bridgeCall(send, 'getUserBridge', 'doCreate', user, 'APP_ID')),
	'user.update': (send: typeof Messenger.sendRequest, user: IUser, updates: Partial<IUser>) =>
		bridgeCall(send, 'getUserBridge', 'doUpdate', user, updates, 'APP_ID'),
	'user.getUserUnreadMessageCount': (send: typeof Messenger.sendRequest, uid: string) =>
		bridgeCall(send, 'getUserBridge', 'doGetUserUnreadMessageCount', uid, 'APP_ID'),
	'user.getUserRoomIds': (send: typeof Messenger.sendRequest, userId: string) =>
		bridgeCall(send, 'getUserBridge', 'doGetUserRoomIds', userId, 'APP_ID'),
	'user.deleteUsersCreatedByApp': (send: typeof Messenger.sendRequest, appId: string, type: UserType.APP | UserType.BOT) =>
		bridgeCall(send, 'getUserBridge', 'doDeleteUsersCreatedByApp', appId, type),
	'user.deactivate': (send: typeof Messenger.sendRequest, userId: string, confirmRelinquish: boolean) =>
		bridgeCall(send, 'getUserBridge', 'doDeactivate', userId, confirmRelinquish, 'APP_ID'),
	'user.setActiveState': async (send: typeof Messenger.sendRequest, userId: string, state: object) => {
		await bridgeCall(send, 'getUserBridge', 'doSetActiveState', userId, state, 'APP_ID');
	},
	'user.endActiveState': async (send: typeof Messenger.sendRequest, userId: string, statusId?: string) => {
		await bridgeCall(send, 'getUserBridge', 'doEndActiveState', userId, 'APP_ID', statusId);
	},
	'livechat.isOnline': (send: typeof Messenger.sendRequest, departmentId?: string) =>
		bridgeCall(send, 'getLivechatBridge', 'doIsOnline', departmentId, 'APP_ID'),
	'livechat.isOnlineAsync': (send: typeof Messenger.sendRequest, departmentId?: string) =>
		bridgeCall<boolean>(send, 'getLivechatBridge', 'doIsOnlineAsync', departmentId, 'APP_ID'),
	'livechat.createMessage': async (send: typeof Messenger.sendRequest, message: ILivechatMessage) =>
		String(await bridgeCall(send, 'getLivechatBridge', 'doCreateMessage', message, 'APP_ID')),
	'livechat.createVisitor': (send: typeof Messenger.sendRequest, visitor: IVisitor) =>
		bridgeCall<string>(send, 'getLivechatBridge', 'doCreateVisitor', visitor, 'APP_ID'),
	'livechat.createAndReturnVisitor': (send: typeof Messenger.sendRequest, visitor: IVisitor) =>
		bridgeCall<IVisitor | undefined>(send, 'getLivechatBridge', 'doCreateAndReturnVisitor', visitor, 'APP_ID'),
	'livechat.findVisitors': (send: typeof Messenger.sendRequest, query: object) =>
		bridgeCall<IVisitor[]>(send, 'getLivechatBridge', 'doFindVisitors', query, 'APP_ID'),
	'livechat.findVisitorById': (send: typeof Messenger.sendRequest, id: string) =>
		bridgeCall<IVisitor | undefined>(send, 'getLivechatBridge', 'doFindVisitorById', id, 'APP_ID'),
	'livechat.findVisitorByEmail': (send: typeof Messenger.sendRequest, email: string) =>
		bridgeCall<IVisitor | undefined>(send, 'getLivechatBridge', 'doFindVisitorByEmail', email, 'APP_ID'),
	'livechat.findVisitorByToken': (send: typeof Messenger.sendRequest, token: string) =>
		bridgeCall<IVisitor | undefined>(send, 'getLivechatBridge', 'doFindVisitorByToken', token, 'APP_ID'),
	'livechat.findVisitorByPhoneNumber': (send: typeof Messenger.sendRequest, phoneNumber: string) =>
		bridgeCall<IVisitor | undefined>(send, 'getLivechatBridge', 'doFindVisitorByPhoneNumber', phoneNumber, 'APP_ID'),
	'livechat.resolveVisitor': (
		send: typeof Messenger.sendRequest,
		externalId: Omit<IVisitorExternalIdentifier, 'appId'>,
		contactData?: ResolveVisitorContactData,
	) => bridgeCall<IVisitor | undefined>(send, 'getLivechatBridge', 'doResolveVisitor', externalId, contactData, 'APP_ID'),
	'livechat.transferVisitor': (send: typeof Messenger.sendRequest, visitor: IVisitor, transferData: ILivechatTransferData) =>
		bridgeCall<boolean>(send, 'getLivechatBridge', 'doTransferVisitor', visitor, transferData, 'APP_ID'),
	'livechat.updateVisitorExternalId': (
		send: typeof Messenger.sendRequest,
		visitorId: string,
		externalId: Omit<IVisitorExternalIdentifier, 'appId'>,
	) => bridgeCall<IVisitor | undefined>(send, 'getLivechatBridge', 'doUpdateVisitorExternalId', visitorId, externalId, 'APP_ID'),
	'livechat.createRoom': (send: typeof Messenger.sendRequest, visitor: IVisitor, agent: IUser, extraParams?: IExtraRoomParams) =>
		bridgeCall<ILivechatRoom>(send, 'getLivechatBridge', 'doCreateRoom', visitor, agent, 'APP_ID', extraParams),
	'livechat.closeRoom': (send: typeof Messenger.sendRequest, room: ILivechatRoom, comment: string, closer?: IUser) =>
		bridgeCall<boolean>(send, 'getLivechatBridge', 'doCloseRoom', room, comment, closer, 'APP_ID'),
	'livechat.countOpenRoomsByAgentId': (send: typeof Messenger.sendRequest, agentId: string) =>
		bridgeCall<number>(send, 'getLivechatBridge', 'doCountOpenRoomsByAgentId', agentId, 'APP_ID'),
	'livechat.findOpenRoomsByAgentId': (send: typeof Messenger.sendRequest, agentId: string) =>
		bridgeCall<ILivechatRoom[]>(send, 'getLivechatBridge', 'doFindOpenRoomsByAgentId', agentId, 'APP_ID'),
	'livechat.findRooms': (send: typeof Messenger.sendRequest, visitor: IVisitor, departmentId?: string) =>
		bridgeCall<ILivechatRoom[]>(send, 'getLivechatBridge', 'doFindRooms', visitor, departmentId, 'APP_ID'),
	'livechat.findDepartmentByIdOrName': (send: typeof Messenger.sendRequest, value: string) =>
		bridgeCall<IDepartment | undefined>(send, 'getLivechatBridge', 'doFindDepartmentByIdOrName', value, 'APP_ID'),
	'livechat.findDepartmentsEnabledWithAgents': (send: typeof Messenger.sendRequest) =>
		bridgeCall<IDepartment[]>(send, 'getLivechatBridge', 'doFindDepartmentsEnabledWithAgents', 'APP_ID'),
	'livechat.fetchLivechatRoomMessages': (send: typeof Messenger.sendRequest, roomId: string) =>
		bridgeCall<IMessage[]>(send, 'getLivechatBridge', 'do_fetchLivechatRoomMessages', 'APP_ID', roomId),
	'livechat.setCustomFields': (send: typeof Messenger.sendRequest, token: string, key: string, value: string, overwrite: boolean) =>
		bridgeCall(send, 'getLivechatBridge', 'doSetCustomFields', { token, key, value, overwrite }, 'APP_ID').then(
			(result) => (result as number) > 0,
		),
	'http.call': (send: typeof Messenger.sendRequest, appId: string, method: string, url: string, request: object) =>
		bridgeCall(send, 'getHttpBridge', 'doCall', { appId, method, url, request }),
	'appResource.provideSlashCommand': (send: typeof Messenger.sendRequest, slashcommand: object) =>
		bridgeCall<void>(send, 'getAppResourceBridge', 'doProvideSlashCommand', slashcommand, 'APP_ID'),
	'appResource.modifySlashCommand': (send: typeof Messenger.sendRequest, slashcommand: object) =>
		bridgeCall<void>(send, 'getAppResourceBridge', 'doModifySlashCommand', slashcommand, 'APP_ID'),
	'appResource.enableSlashCommand': (send: typeof Messenger.sendRequest, command: string) =>
		bridgeCall<void>(send, 'getAppResourceBridge', 'doEnableSlashCommand', command, 'APP_ID'),
	'appResource.disableSlashCommand': (send: typeof Messenger.sendRequest, command: string) =>
		bridgeCall<void>(send, 'getAppResourceBridge', 'doDisableSlashCommand', command, 'APP_ID'),
	'appResource.provideApi': async (send: typeof Messenger.sendRequest, api: object) => {
		await bridgeCall(send, 'getAppResourceBridge', 'doProvideApi', api, 'APP_ID');
	},
	'appResource.listApis': (send: typeof Messenger.sendRequest) => bridgeCall(send, 'getAppResourceBridge', 'doListApis', 'APP_ID'),
	'appResource.registerProcessors': (send: typeof Messenger.sendRequest, processors: object[]) =>
		bridgeCall<void | Array<string>>(send, 'getAppResourceBridge', 'doRegisterProcessors', processors, 'APP_ID'),
	'appResource.registerActionButton': (send: typeof Messenger.sendRequest, button: object) =>
		bridgeCall(send, 'getAppResourceBridge', 'doRegisterActionButton', button, 'APP_ID'),
	'appResource.registerExternalComponent': (send: typeof Messenger.sendRequest, externalComponent: object) =>
		bridgeCall<void>(send, 'getAppResourceBridge', 'doRegisterExternalComponent', externalComponent, 'APP_ID'),
	'appResource.provideVideoConfProvider': (send: typeof Messenger.sendRequest, provider: object) =>
		bridgeCall<void>(send, 'getAppResourceBridge', 'doProvideVideoConfProvider', provider, 'APP_ID'),
	'appResource.registerOutboundProvider': (send: typeof Messenger.sendRequest, provider: object) =>
		bridgeCall<void>(send, 'getAppResourceBridge', 'doRegisterOutboundProvider', provider, 'APP_ID'),
	'appResource.provideSetting': (send: typeof Messenger.sendRequest, setting: object) =>
		bridgeCall<void>(send, 'getAppResourceBridge', 'doProvideSetting', setting, 'APP_ID'),
	'appResource.getSettingById': (send: typeof Messenger.sendRequest, id: string) =>
		bridgeCall<ISetting>(send, 'getAppResourceBridge', 'doGetSettingById', id, 'APP_ID'),
	'appResource.updateSettingValue': async (send: typeof Messenger.sendRequest, id: string, value: unknown) => {
		await bridgeCall(send, 'getAppResourceBridge', 'doUpdateSettingValue', id, value, 'APP_ID');
	},
	'appResource.updateSettingSelectOptions': async (send: typeof Messenger.sendRequest, id: string, values: unknown) => {
		await bridgeCall(send, 'getAppResourceBridge', 'doUpdateSettingSelectOptions', id, values, 'APP_ID');
	},
	'callHistory.getById': (send: typeof Messenger.sendRequest, id: string, uid: string) =>
		bridgeCall(send, 'getCallHistoryBridge', 'doGetById', id, uid, 'APP_ID'),
	'callHistory.getByCallId': (send: typeof Messenger.sendRequest, callId: string, uid: string) =>
		bridgeCall(send, 'getCallHistoryBridge', 'doGetByCallId', callId, uid, 'APP_ID'),
	'callHistory.search': (send: typeof Messenger.sendRequest, uid: string, filters?: object, pagination?: object) =>
		bridgeCall(send, 'getCallHistoryBridge', 'doSearch', uid, filters, pagination, 'APP_ID'),
	'cloudWorkspace.getWorkspaceToken': (send: typeof Messenger.sendRequest, scope: string) =>
		bridgeCall(send, 'getCloudWorkspaceBridge', 'doGetWorkspaceToken', scope, 'APP_ID'),
	'contact.getById': (send: typeof Messenger.sendRequest, contactId: string) =>
		bridgeCall(send, 'getContactBridge', 'doGetById', contactId, 'APP_ID'),
	'contact.verifyContact': (send: typeof Messenger.sendRequest, verifyContactChannelParams: object) =>
		bridgeCall<void>(send, 'getContactBridge', 'doVerifyContact', verifyContactChannelParams, 'APP_ID'),
	'contact.addContactEmail': (send: typeof Messenger.sendRequest, contactId: string, email: string) =>
		bridgeCall(send, 'getContactBridge', 'doAddContactEmail', contactId, email, 'APP_ID'),
	'environmentalVariable.getValueByName': (send: typeof Messenger.sendRequest, envVarName: string) =>
		bridgeCall<string>(send, 'getEnvironmentalVariableBridge', 'doGetValueByName', envVarName, 'APP_ID'),
	'environmentalVariable.isReadable': (send: typeof Messenger.sendRequest, envVarName: string) =>
		bridgeCall<boolean>(send, 'getEnvironmentalVariableBridge', 'doIsReadable', envVarName, 'APP_ID'),
	'environmentalVariable.isSet': (send: typeof Messenger.sendRequest, envVarName: string) =>
		bridgeCall<boolean>(send, 'getEnvironmentalVariableBridge', 'doIsSet', envVarName, 'APP_ID'),
	'internal.getUsernamesOfRoomById': (send: typeof Messenger.sendRequest, roomId: string) =>
		bridgeCall(send, 'getInternalBridge', 'doGetUsernamesOfRoomById', roomId),
	'thread.getById': async (send: typeof Messenger.sendRequest, messageId: string) =>
		(await bridgeCall<Array<object> | null>(send, 'getThreadBridge', 'doGetById', messageId, 'APP_ID')) ?? undefined,
	'uiInteraction.notifyUser': (send: typeof Messenger.sendRequest, user: object, interaction: object) =>
		bridgeCall<void>(send, 'getUiInteractionBridge', 'doNotifyUser', user, interaction, 'APP_ID'),
	'upload.getById': (send: typeof Messenger.sendRequest, id: string) =>
		bridgeCall<object>(send, 'getUploadBridge', 'doGetById', id, 'APP_ID'),
	'upload.getBuffer': (send: typeof Messenger.sendRequest, upload: object) =>
		bridgeCall<Buffer>(send, 'getUploadBridge', 'doGetBuffer', upload, 'APP_ID'),
	'upload.createUpload': (send: typeof Messenger.sendRequest, details: object, buffer: Buffer) =>
		bridgeCall(send, 'getUploadBridge', 'doCreateUpload', details, buffer, 'APP_ID'),
	'videoConference.getById': (send: typeof Messenger.sendRequest, callId: string) =>
		bridgeCall<object>(send, 'getVideoConferenceBridge', 'doGetById', callId, 'APP_ID'),
	'videoConference.create': async (send: typeof Messenger.sendRequest, call: object) =>
		String(await bridgeCall(send, 'getVideoConferenceBridge', 'doCreate', call, 'APP_ID')),
	'videoConference.update': async (send: typeof Messenger.sendRequest, call: object) => {
		await bridgeCall(send, 'getVideoConferenceBridge', 'doUpdate', call, 'APP_ID');
	},
	'oauthApps.create': (send: typeof Messenger.sendRequest, oAuthApp: object) =>
		bridgeCall<string>(send, 'getOAuthAppsBridge', 'doCreate', oAuthApp, 'APP_ID'),
	'oauthApps.update': async (send: typeof Messenger.sendRequest, oAuthApp: object, id: string) => {
		await bridgeCall(send, 'getOAuthAppsBridge', 'doUpdate', oAuthApp, id, 'APP_ID');
	},
	'oauthApps.delete': async (send: typeof Messenger.sendRequest, id: string) => {
		await bridgeCall(send, 'getOAuthAppsBridge', 'doDelete', id, 'APP_ID');
	},
	'oauthApps.getById': (send: typeof Messenger.sendRequest, id: string) =>
		bridgeCall(send, 'getOAuthAppsBridge', 'doGetByid', id, 'APP_ID'),
	'oauthApps.getByName': (send: typeof Messenger.sendRequest, name: string) =>
		bridgeCall(send, 'getOAuthAppsBridge', 'doGetByName', name, 'APP_ID'),
	'scheduler.scheduleOnce': (send: typeof Messenger.sendRequest, job: object) =>
		bridgeCall<void | string>(send, 'getSchedulerBridge', 'doScheduleOnce', job, 'APP_ID'),
	'scheduler.scheduleRecurring': (send: typeof Messenger.sendRequest, job: object) =>
		bridgeCall<void | string>(send, 'getSchedulerBridge', 'doScheduleRecurring', job, 'APP_ID'),
	'scheduler.cancelJob': async (send: typeof Messenger.sendRequest, jobId: string) => {
		await bridgeCall(send, 'getSchedulerBridge', 'doCancelJob', jobId, 'APP_ID');
	},
	'scheduler.cancelAllJobs': async (send: typeof Messenger.sendRequest) => {
		await bridgeCall(send, 'getSchedulerBridge', 'doCancelAllJobs', 'APP_ID');
	},
	'serverSetting.getOneById': (send: typeof Messenger.sendRequest, id: string) =>
		bridgeCall<ISetting>(send, 'getServerSettingBridge', 'doGetOneById', id, 'APP_ID'),
	'serverSetting.isReadableById': (send: typeof Messenger.sendRequest, id: string) =>
		bridgeCall<boolean>(send, 'getServerSettingBridge', 'doIsReadableById', id, 'APP_ID'),
	'serverSetting.hideGroup': async (send: typeof Messenger.sendRequest, name: string) => {
		await bridgeCall(send, 'getServerSettingBridge', 'doHideGroup', name, 'APP_ID');
	},
	'serverSetting.hideSetting': async (send: typeof Messenger.sendRequest, id: string) => {
		await bridgeCall(send, 'getServerSettingBridge', 'doHideSetting', id, 'APP_ID');
	},
	'serverSetting.updateOne': async (send: typeof Messenger.sendRequest, setting: ISetting) => {
		await bridgeCall(send, 'getServerSettingBridge', 'doUpdateOne', setting, 'APP_ID');
	},
	'serverSetting.incrementValue': async (send: typeof Messenger.sendRequest, id: string, value: number) => {
		await bridgeCall(send, 'getServerSettingBridge', 'doIncrementValue', id, value, 'APP_ID');
	},
	'persistence.create': (send: typeof Messenger.sendRequest, data: object) =>
		bridgeCall<string>(send, 'getPersistenceBridge', 'doCreate', data, 'APP_ID'),
	'persistence.createWithAssociations': (send: typeof Messenger.sendRequest, data: object, associations: object[]) =>
		bridgeCall<string>(send, 'getPersistenceBridge', 'doCreateWithAssociations', data, associations, 'APP_ID'),
	'persistence.update': (send: typeof Messenger.sendRequest, id: string, data: object, upsert: boolean) =>
		bridgeCall<string>(send, 'getPersistenceBridge', 'doUpdate', id, data, upsert, 'APP_ID'),
	'persistence.updateByAssociations': (send: typeof Messenger.sendRequest, associations: object[], data: object, upsert: boolean) =>
		bridgeCall<string>(send, 'getPersistenceBridge', 'doUpdateByAssociations', associations, data, upsert, 'APP_ID'),
	'persistence.remove': (send: typeof Messenger.sendRequest, id: string) =>
		bridgeCall<object>(send, 'getPersistenceBridge', 'doRemove', id, 'APP_ID'),
	'persistence.removeByAssociations': (send: typeof Messenger.sendRequest, associations: object[]) =>
		bridgeCall<Array<object>>(send, 'getPersistenceBridge', 'doRemoveByAssociations', associations, 'APP_ID'),
	'persistence.readById': (send: typeof Messenger.sendRequest, id: string) =>
		bridgeCall<object>(send, 'getPersistenceBridge', 'doReadById', id, 'APP_ID'),
	'persistence.readByAssociations': (send: typeof Messenger.sendRequest, associations: object[]) =>
		bridgeCall<Array<object>>(send, 'getPersistenceBridge', 'doReadByAssociations', associations, 'APP_ID'),
	'moderation.report': (send: typeof Messenger.sendRequest, messageId: string, description: string, userId: string, appId: string) =>
		bridgeCall<void>(send, 'getModerationBridge', 'doReport', messageId, description, userId, appId),
	'moderation.dismissReportsByMessageId': (
		send: typeof Messenger.sendRequest,
		messageId: string,
		reason: string,
		action: string,
		appId: string,
	) => bridgeCall<void>(send, 'getModerationBridge', 'doDismissReportsByMessageId', messageId, reason, action, appId),
	'moderation.dismissReportsByUserId': (
		send: typeof Messenger.sendRequest,
		userId: string,
		reason: string,
		action: string,
		appId: string,
	) => bridgeCall<void>(send, 'getModerationBridge', 'doDismissReportsByUserId', userId, reason, action, appId),
} as const;

const EMAIL: IEmail = {
	to: ['a@b.c', 'd@e.f'],
	from: 'x@y.z',
	subject: 's',
	text: 't',
	headers: { 'X-Test': { nested: ['1'] } } as never,
};

/** The real accessors of the subprocess, on the same sender as the legacy emitters. */
type Accessors = {
	role: RoleRead;
	email: EmailCreator;
	messageRead: MessageRead;
	roomRead: RoomRead;
	userRead: UserRead;
	livechatRead: LivechatRead;
	livechatCreator: ILivechatCreator;
	livechatUpdater: ILivechatUpdater;
	messageUpdater: MessageUpdater;
	creator: ModifyCreator;
	updater: ModifyUpdater;
	extender: ModifyExtender;
	deleter: ModifyDeleter;
	notifier: Notifier;
	http: Http;
	moderation: ModerationModify;
	appAccessors: AppAccessors;
	persistence: Persistence;
	persistenceRead: PersistenceRead;
	callHistoryRead: CallHistoryRead;
	cloudWorkspaceRead: CloudWorkspaceRead;
	contactRead: ContactRead;
	environmentalVariableRead: EnvironmentalVariableRead;
	oauthAppsModify: OAuthAppsModify;
	threadRead: ThreadRead;
	uiController: UIController;
	uploadRead: UploadRead;
	videoConferenceRead: VideoConferenceRead;
	oauthAppsReader: OAuthAppsReader;
	scheduler: SchedulerModify;
	serverSettingRead: ServerSettingRead;
	serverSettingsModify: ServerSettingsModify;
	serverSettingUpdater: ServerSettingUpdater;
};

const ASSOCIATION = new RocketChatAssociationRecord(RocketChatAssociationModel.ROOM, 'r1');
const OTHER_ASSOCIATION = new RocketChatAssociationRecord(RocketChatAssociationModel.MISC, 'key');

/** Waits for the host calls that an accessor sends without waiting for their answer. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

const SLASH_COMMAND = { command: 'cmd', i18nDescription: 'd', i18nParamsExample: 'p', providesPreview: false };
const API = { visibility: 'public', security: 'none', endpoints: [{ path: 'hello' }] };

type Case = {
	name: string;
	path: keyof typeof legacyEmitters;
	viaContract: (accessors: Accessors, appId: string) => Promise<unknown>;
	/** `appId` is the app id of the connection, for a case whose handler sets a nested app id to it. */
	viaLegacy: (send: typeof Messenger.sendRequest, appId: string) => Promise<unknown>;
	/** False when the accessor builds something from the answer, so that only the stub calls and the host answers are compared. */
	compareOutcome?: boolean;
	/** The requests that no recording stub sees, because the bridge behind them is not stubbed. */
	unstubbedRequests?: number;
	/** The stub calls beyond one for each request, when a host method makes more than one. */
	extraStubCalls?: number;
};

const NEW_ROOM = { type: 'c', creator: USER, slugifiedName: 'room', displayName: 'Room' };
const NEW_USER = { username: 'bot', name: 'Bot' };
const ACTIVE_STATE = {
	statusDefault: 'busy',
	statusSource: 'manual' as const,
	statusText: 'focus',
	statusExpiresAt: new Date(86_400_000),
	statusId: 's1',
};
const NEW_DISCUSSION = { creator: USER, parentRoom: ROOM, slugifiedName: 'discussion', displayName: 'Discussion' };

const cases: Case[] = [
	{
		name: 'roleRead.getOneByIdOrName',
		path: 'role.getOneByIdOrName',
		viaContract: ({ role }) => role.getOneByIdOrName('admin'),
		viaLegacy: (send) => legacyEmitters['role.getOneByIdOrName'](send, 'admin'),
	},
	{
		name: 'roleRead.getCustomRoles',
		path: 'role.getCustomRoles',
		viaContract: ({ role }) => role.getCustomRoles(),
		viaLegacy: (send) => legacyEmitters['role.getCustomRoles'](send),
	},
	{
		name: 'emailCreator.send',
		path: 'email.sendEmail',
		viaContract: ({ email }) => email.send(EMAIL),
		viaLegacy: (send) => legacyEmitters['email.sendEmail'](send, EMAIL),
	},
	{
		name: 'messageRead.getById',
		path: 'message.getById',
		viaContract: ({ messageRead }) => messageRead.getById('m1'),
		viaLegacy: (send) => legacyEmitters['message.getById'](send, 'm1'),
	},
	{
		name: 'modifyUpdater.message',
		path: 'message.getById',
		compareOutcome: false,
		viaContract: ({ updater }) => updater.message('m1', USER),
		viaLegacy: (send) => legacyEmitters['message.getById'](send, 'm1'),
	},
	{
		name: 'modifyExtender.extendMessage',
		path: 'message.getById',
		compareOutcome: false,
		viaContract: ({ extender }) => extender.extendMessage('m1', USER),
		viaLegacy: (send) => legacyEmitters['message.getById'](send, 'm1'),
	},
	{
		// The id of the created message comes back as a string.
		name: 'modifyCreator.finish',
		path: 'message.create',
		viaContract: ({ creator }) => creator.finish(creator.startMessage({ room: ROOM, sender: USER, text: 'hi' } as IMessage)),
		viaLegacy: async (send) => String(await legacyEmitters['message.create'](send, { room: ROOM, sender: USER, text: 'hi' } as IMessage)),
	},
	{
		name: 'modifyUpdater.finish',
		path: 'message.update',
		viaContract: ({ updater }) => {
			const builder = new MessageBuilder({ ...MESSAGE });

			builder.setEditor(USER);
			builder.setText('new');

			return updater.finish(builder);
		},
		viaLegacy: (send) => legacyEmitters['message.update'](send, { id: 'm1', editor: USER, text: 'new' }),
	},
	{
		name: 'modifyExtender.finish',
		path: 'message.update',
		viaContract: ({ extender }) => extender.finish(new MessageExtender({ ...MESSAGE, editor: USER, attachments: [] })),
		viaLegacy: (send) => legacyEmitters['message.update'](send, { ...MESSAGE, editor: USER, attachments: [] }),
	},
	{
		name: 'notifier.notifyUser',
		path: 'message.notifyUser',
		viaContract: ({ notifier }) => notifier.notifyUser(USER, { ...MESSAGE }),
		viaLegacy: (send) => legacyEmitters['message.notifyUser'](send, USER, { ...MESSAGE }),
	},
	{
		name: 'notifier.notifyRoom',
		path: 'message.notifyRoom',
		viaContract: ({ notifier }) => notifier.notifyRoom(ROOM, { ...MESSAGE }),
		viaLegacy: (send) => legacyEmitters['message.notifyRoom'](send, ROOM, { ...MESSAGE }),
	},
	{
		// Typing and the stop function make the same two host calls on both paths.
		name: 'notifier.typing and the stop function',
		path: 'message.typing',
		viaContract: async ({ notifier }) => {
			const stop = await notifier.typing({ id: 'r1', username: 'bot' });

			await stop();
		},
		viaLegacy: async (send) => {
			const options = { id: 'r1', username: 'bot', scope: 'room' } as ITypingOptions;

			await legacyEmitters['message.typing'](send, options, true);
			await legacyEmitters['message.typing'](send, options, false);
		},
	},
	{
		name: 'modifyDeleter.deleteMessage',
		path: 'message.delete',
		viaContract: ({ deleter }) => deleter.deleteMessage(MESSAGE, USER),
		viaLegacy: (send) => legacyEmitters['message.delete'](send, MESSAGE, USER),
	},
	{
		name: 'messageUpdater.addReaction',
		path: 'message.addReaction',
		viaContract: ({ messageUpdater }) => messageUpdater.addReaction('m1', 'u1', ':smile:'),
		viaLegacy: (send) => legacyEmitters['message.addReaction'](send, 'm1', 'u1', ':smile:'),
	},
	{
		name: 'messageUpdater.removeReaction',
		path: 'message.removeReaction',
		viaContract: ({ messageUpdater }) => messageUpdater.removeReaction('m1', 'u1', ':smile:'),
		viaLegacy: (send) => legacyEmitters['message.removeReaction'](send, 'm1', 'u1', ':smile:'),
	},
	{
		// The id of the created room comes back as a string.
		name: 'modifyCreator.finish for a room',
		path: 'room.create',
		viaContract: ({ creator }) => {
			const builder = creator.startRoom({ ...NEW_ROOM } as IRoom);

			builder.setMembersToBeAddedByUsernames(['a']);

			return creator.finish(builder);
		},
		viaLegacy: (send) => legacyEmitters['room.create'](send, { ...NEW_ROOM } as IRoom, ['a']),
	},
	{
		name: 'roomRead.getById',
		path: 'room.getById',
		viaContract: ({ roomRead }) => roomRead.getById('r1'),
		viaLegacy: (send) => legacyEmitters['room.getById'](send, 'r1'),
	},
	{
		name: 'modifyUpdater.room',
		path: 'room.getById',
		compareOutcome: false,
		viaContract: ({ updater }) => updater.room('r1', USER),
		viaLegacy: (send) => legacyEmitters['room.getById'](send, 'r1'),
	},
	{
		name: 'modifyExtender.extendRoom',
		path: 'room.getById',
		compareOutcome: false,
		viaContract: ({ extender }) => extender.extendRoom('r1', USER),
		viaLegacy: (send) => legacyEmitters['room.getById'](send, 'r1'),
	},
	{
		name: 'roomRead.getByName',
		path: 'room.getByName',
		viaContract: ({ roomRead }) => roomRead.getByName('general'),
		viaLegacy: (send) => legacyEmitters['room.getByName'](send, 'general'),
	},
	{
		name: 'roomRead.getCreatorUserById',
		path: 'room.getCreatorById',
		viaContract: ({ roomRead }) => roomRead.getCreatorUserById('r1'),
		viaLegacy: (send) => legacyEmitters['room.getCreatorById'](send, 'r1'),
	},
	{
		name: 'roomRead.getCreatorUserByName',
		path: 'room.getCreatorByName',
		viaContract: ({ roomRead }) => roomRead.getCreatorUserByName('general'),
		viaLegacy: (send) => legacyEmitters['room.getCreatorByName'](send, 'general'),
	},
	{
		name: 'roomRead.getDirectByUsernames',
		path: 'room.getDirectByUsernames',
		viaContract: ({ roomRead }) => roomRead.getDirectByUsernames(['a', 'b']),
		viaLegacy: (send) => legacyEmitters['room.getDirectByUsernames'](send, ['a', 'b']),
	},
	{
		name: 'roomRead.getMembers',
		path: 'room.getMembers',
		viaContract: ({ roomRead }) => roomRead.getMembers('r1'),
		viaLegacy: (send) => legacyEmitters['room.getMembers'](send, 'r1'),
	},
	{
		name: 'roomRead.getAllRooms',
		path: 'room.getAllRooms',
		viaContract: ({ roomRead }) => roomRead.getAllRooms({ teams: true }),
		viaLegacy: (send) => legacyEmitters['room.getAllRooms'](send, { teams: true }, { limit: 100, skip: 0 }),
	},
	{
		name: 'modifyUpdater.finish for a room',
		path: 'room.update',
		viaContract: ({ updater }) => {
			const builder = new RoomBuilder({ ...ROOM, type: 'c', displayName: 'Room', slugifiedName: 'room', creator: USER } as IRoom);

			builder.setDisplayName('Renamed');
			builder.setMembersToBeAddedByUsernames(['a']);

			return updater.finish(builder);
		},
		viaLegacy: (send) => legacyEmitters['room.update'](send, { id: 'r1', displayName: 'Renamed' }, ['a']),
	},
	{
		name: 'modifyExtender.finish for a room',
		path: 'room.update',
		viaContract: ({ extender }) => {
			const extended = new RoomExtender({ ...ROOM, customFields: {} } as IRoom);

			extended.addCustomField('key', 'value');
			extended.addMember(USER);

			return extender.finish(extended);
		},
		viaLegacy: (send) => legacyEmitters['room.update'](send, { ...ROOM, customFields: { key: 'value' } } as IRoom, ['user']),
	},
	{
		// The id of the created discussion comes back as a string.
		name: 'modifyCreator.finish for a discussion',
		path: 'room.createDiscussion',
		viaContract: ({ creator }) => {
			const builder = creator.startDiscussion({ ...NEW_DISCUSSION } as IRoom);

			builder.setParentMessage(MESSAGE);
			builder.setReply('hi');
			builder.setMembersToBeAddedByUsernames(['a']);

			return creator.finish(builder);
		},
		viaLegacy: (send) => legacyEmitters['room.createDiscussion'](send, { ...NEW_DISCUSSION, type: 'p' } as IRoom, MESSAGE, 'hi', ['a']),
	},
	{
		name: 'modifyDeleter.deleteRoom',
		path: 'room.delete',
		viaContract: ({ deleter }) => deleter.deleteRoom('r1'),
		viaLegacy: (send) => legacyEmitters['room.delete'](send, 'r1'),
	},
	{
		name: 'roomRead.getModerators',
		path: 'room.getModerators',
		viaContract: ({ roomRead }) => roomRead.getModerators('r1'),
		viaLegacy: (send) => legacyEmitters['room.getModerators'](send, 'r1'),
	},
	{
		name: 'roomRead.getOwners',
		path: 'room.getOwners',
		viaContract: ({ roomRead }) => roomRead.getOwners('r1'),
		viaLegacy: (send) => legacyEmitters['room.getOwners'](send, 'r1'),
	},
	{
		name: 'roomRead.getLeaders',
		path: 'room.getLeaders',
		viaContract: ({ roomRead }) => roomRead.getLeaders('r1'),
		viaLegacy: (send) => legacyEmitters['room.getLeaders'](send, 'r1'),
	},
	{
		name: 'roomRead.getMessages',
		path: 'room.getMessages',
		viaContract: ({ roomRead }) => roomRead.getMessages('r1'),
		viaLegacy: (send) => legacyEmitters['room.getMessages'](send, 'r1', { limit: 100, showThreadMessages: true }),
	},
	{
		name: 'modifyDeleter.removeUsersFromRoom',
		path: 'room.removeUsers',
		viaContract: ({ deleter }) => deleter.removeUsersFromRoom('r1', ['a', 'b']),
		viaLegacy: (send) => legacyEmitters['room.removeUsers'](send, 'r1', ['a', 'b']),
	},
	{
		name: 'roomRead.getUnreadByUser',
		path: 'room.getUnreadByUser',
		viaContract: ({ roomRead }) => roomRead.getUnreadByUser('r1', 'u1'),
		viaLegacy: (send) =>
			legacyEmitters['room.getUnreadByUser'](send, 'r1', 'u1', {
				limit: 100,
				sort: { createdAt: 'asc' },
				skip: 0,
				showThreadMessages: true,
			}),
	},
	{
		name: 'roomRead.getUserUnreadMessageCount',
		path: 'room.getUserUnreadMessageCount',
		viaContract: ({ roomRead }) => roomRead.getUserUnreadMessageCount('r1', 'u1'),
		viaLegacy: (send) => legacyEmitters['room.getUserUnreadMessageCount'](send, 'r1', 'u1'),
	},
	{
		name: 'userRead.getById',
		path: 'user.getById',
		viaContract: ({ userRead }) => userRead.getById('u1'),
		viaLegacy: (send) => legacyEmitters['user.getById'](send, 'u1'),
	},
	{
		name: 'userRead.getByUsername',
		path: 'user.getByUsername',
		viaContract: ({ userRead }) => userRead.getByUsername('user'),
		viaLegacy: (send) => legacyEmitters['user.getByUsername'](send, 'user'),
	},
	{
		name: 'userRead.getBySipExtension',
		path: 'user.getBySipExtension',
		viaContract: ({ userRead }) => userRead.getBySipExtension('100'),
		viaLegacy: (send) => legacyEmitters['user.getBySipExtension'](send, '100'),
	},
	{
		name: 'userRead.getAppUser without an argument',
		path: 'user.getAppUser',
		viaContract: ({ userRead }) => userRead.getAppUser(),
		viaLegacy: (send) => legacyEmitters['user.getAppUser'](send),
	},
	{
		name: 'modifyCreator.finish for a message without a sender',
		path: 'user.getAppUser',
		viaContract: ({ creator }) => creator.finish(creator.startMessage({ room: ROOM, text: 'hi' } as IMessage)),
		viaLegacy: async (send) => {
			const sender = (await legacyEmitters['user.getAppUser'](send)) as IUser;

			return String(await legacyEmitters['message.create'](send, { room: ROOM, text: 'hi', sender } as IMessage));
		},
	},
	{
		name: 'notifier.notifyUser without a sender',
		path: 'user.getAppUser',
		viaContract: ({ notifier }) => notifier.notifyUser(USER, { room: ROOM, text: 'hi' } as IMessage),
		viaLegacy: async (send) => {
			const sender = (await legacyEmitters['user.getAppUser'](send)) as IUser;

			await legacyEmitters['message.notifyUser'](send, USER, { room: ROOM, text: 'hi', sender } as IMessage);
		},
	},
	{
		name: 'notifier.notifyRoom without a sender',
		path: 'user.getAppUser',
		viaContract: ({ notifier }) => notifier.notifyRoom(ROOM, { room: ROOM, text: 'hi' } as IMessage),
		viaLegacy: async (send) => {
			const sender = (await legacyEmitters['user.getAppUser'](send)) as IUser;

			await legacyEmitters['message.notifyRoom'](send, ROOM, { room: ROOM, text: 'hi', sender } as IMessage);
		},
	},
	{
		// A typing notification without a username uses the name of the app user.
		name: 'notifier.typing without a username',
		path: 'user.getAppUser',
		viaContract: async ({ notifier }) => {
			const stop = await notifier.typing({ id: 'r1' });

			await stop();
		},
		viaLegacy: async (send) => {
			const appUser = (await legacyEmitters['user.getAppUser'](send)) as IUser;
			const options = { id: 'r1', scope: 'room', username: appUser?.name || '' } as ITypingOptions;

			await legacyEmitters['message.typing'](send, options, true);
			await legacyEmitters['message.typing'](send, options, false);
		},
	},
	{
		// An upload without a user fails the same way on both paths.
		name: 'uploadCreator.uploadBuffer without a user',
		path: 'user.getAppUser',
		viaContract: ({ creator }) => creator.getUploadCreator().uploadBuffer(Buffer.from([1, 2]), { filename: 'f', room: ROOM } as never),
		viaLegacy: async (send) => {
			const user = (await legacyEmitters['user.getAppUser'](send)) as IUser;
			const details = { name: 'f', size: 2, rid: 'r1', userId: user?.id, visitorToken: undefined };

			return bridgeCall(send, 'getUploadBridge', 'doCreateUpload', details, Buffer.from([1, 2]), 'APP_ID');
		},
	},
	{
		// The id of the created user comes back as a string.
		name: 'modifyCreator.finish for a user',
		path: 'user.create',
		viaContract: ({ creator }) => creator.finish(new UserBuilder({ ...NEW_USER })),
		viaLegacy: (send) => legacyEmitters['user.create'](send, { ...NEW_USER }),
	},
	{
		name: 'modifyCreator.finish for a bot user without an app id',
		path: 'user.create',
		viaContract: ({ creator }) => creator.finish(creator.startBotUser({ ...NEW_USER })),
		viaLegacy: (send) => legacyEmitters['user.create'](send, { ...NEW_USER, type: 'bot' as UserType.BOT }),
	},
	{
		name: 'modifyCreator.finish for a bot user with the app id of the connection',
		path: 'user.create',
		viaContract: ({ creator }, appId) => creator.finish(creator.startBotUser({ ...NEW_USER, appId })),
		viaLegacy: (send, appId) => legacyEmitters['user.create'](send, { ...NEW_USER, type: 'bot' as UserType.BOT, appId }),
	},
	{
		// An app id of another app in the descriptor of a new user is the app id of the connection at the host method.
		name: 'modifyCreator.finish for a bot user with the app id of another app',
		path: 'user.create',
		viaContract: ({ creator }) => creator.finish(creator.startBotUser({ ...NEW_USER, appId: 'other-app' })),
		viaLegacy: (send, appId) => legacyEmitters['user.create'](send, { ...NEW_USER, type: 'bot' as UserType.BOT, appId }),
	},
	{
		name: 'userUpdater.updateStatusText',
		path: 'user.update',
		viaContract: ({ updater }) => updater.getUserUpdater().updateStatusText(USER, 'brb'),
		viaLegacy: (send) => legacyEmitters['user.update'](send, USER, { statusText: 'brb' }),
	},
	{
		name: 'userUpdater.updateStatus',
		path: 'user.update',
		viaContract: ({ updater }) => updater.getUserUpdater().updateStatus(USER, 'brb', 'away' as never),
		viaLegacy: (send) => legacyEmitters['user.update'](send, USER, { statusText: 'brb', status: 'away' }),
	},
	{
		name: 'userUpdater.updateBio',
		path: 'user.update',
		viaContract: ({ updater }) => updater.getUserUpdater().updateBio(USER, 'a bio'),
		viaLegacy: (send) => legacyEmitters['user.update'](send, USER, { bio: 'a bio' }),
	},
	{
		name: 'userUpdater.updateCustomFields',
		path: 'user.update',
		viaContract: ({ updater }) => updater.getUserUpdater().updateCustomFields(USER, { team: 'a', nested: { n: 1 } }),
		viaLegacy: (send) => legacyEmitters['user.update'](send, USER, { customFields: { team: 'a', nested: { n: 1 } } }),
	},
	{
		name: 'userRead.getUserUnreadMessageCount',
		path: 'user.getUserUnreadMessageCount',
		viaContract: ({ userRead }) => userRead.getUserUnreadMessageCount('u1'),
		viaLegacy: (send) => legacyEmitters['user.getUserUnreadMessageCount'](send, 'u1'),
	},
	{
		name: 'userRead.getUserRoomIds',
		path: 'user.getUserRoomIds',
		viaContract: ({ userRead }) => userRead.getUserRoomIds('u1'),
		viaLegacy: (send) => legacyEmitters['user.getUserRoomIds'](send, 'u1'),
	},
	{
		// The app id that the app passes names the target app, and it reaches the host method as it is.
		name: 'modifyDeleter.deleteUsers',
		path: 'user.deleteUsersCreatedByApp',
		viaContract: ({ deleter }) => deleter.deleteUsers('other-app', 'bot' as UserType.BOT),
		viaLegacy: (send) => legacyEmitters['user.deleteUsersCreatedByApp'](send, 'other-app', 'bot' as UserType.BOT),
	},
	{
		name: 'userUpdater.deactivate',
		path: 'user.deactivate',
		viaContract: ({ updater }) => updater.getUserUpdater().deactivate('u1', true),
		viaLegacy: (send) => legacyEmitters['user.deactivate'](send, 'u1', true),
	},
	{
		name: 'userUpdater.setActiveState',
		path: 'user.setActiveState',
		viaContract: ({ updater }) => updater.getUserUpdater().setActiveState('u1', ACTIVE_STATE),
		viaLegacy: (send) => legacyEmitters['user.setActiveState'](send, 'u1', ACTIVE_STATE),
	},
	{
		name: 'userUpdater.endActiveState with a status id',
		path: 'user.endActiveState',
		viaContract: ({ updater }) => updater.getUserUpdater().endActiveState('u1', 's1'),
		viaLegacy: (send) => legacyEmitters['user.endActiveState'](send, 'u1', 's1'),
	},
	{
		name: 'userUpdater.endActiveState without a status id',
		path: 'user.endActiveState',
		viaContract: ({ updater }) => updater.getUserUpdater().endActiveState('u1'),
		viaLegacy: (send) => legacyEmitters['user.endActiveState'](send, 'u1'),
	},
	{
		name: 'livechatRead.isOnline without a department',
		path: 'livechat.isOnline',
		viaContract: async ({ livechatRead }) => livechatRead.isOnline(),
		viaLegacy: async (send) => legacyEmitters['livechat.isOnline'](send),
	},
	{
		name: 'livechatRead.isOnline with a department',
		path: 'livechat.isOnline',
		viaContract: async ({ livechatRead }) => livechatRead.isOnline('d1'),
		viaLegacy: async (send) => legacyEmitters['livechat.isOnline'](send, 'd1'),
	},
	{
		name: 'livechatRead.isOnlineAsync without a department',
		path: 'livechat.isOnlineAsync',
		viaContract: ({ livechatRead }) => livechatRead.isOnlineAsync(),
		viaLegacy: (send) => legacyEmitters['livechat.isOnlineAsync'](send),
	},
	{
		name: 'livechatRead.isOnlineAsync with a department',
		path: 'livechat.isOnlineAsync',
		viaContract: ({ livechatRead }) => livechatRead.isOnlineAsync('d1'),
		viaLegacy: (send) => legacyEmitters['livechat.isOnlineAsync'](send, 'd1'),
	},
	{
		name: 'modifyCreator.finish for a livechat message of a visitor',
		path: 'livechat.createMessage',
		viaContract: ({ creator }) =>
			creator.finish(creator.startLivechatMessage({ room: LIVECHAT_ROOM, visitor: VISITOR, text: 'hi' } as never)),
		viaLegacy: (send) =>
			legacyEmitters['livechat.createMessage'](send, { room: LIVECHAT_ROOM, visitor: VISITOR, text: 'hi', token: 'tok' } as never),
	},
	{
		name: 'modifyCreator.finish for a livechat message with a token and no visitor',
		path: 'livechat.createMessage',
		viaContract: ({ creator }) => creator.finish(creator.startLivechatMessage({ room: LIVECHAT_ROOM, token: 'tok', text: 'hi' } as never)),
		viaLegacy: (send) => legacyEmitters['livechat.createMessage'](send, { room: LIVECHAT_ROOM, text: 'hi', token: 'tok' } as never),
	},
	{
		name: 'modifyCreator.finish for a livechat message of an agent',
		path: 'message.create',
		viaContract: ({ creator }) => creator.finish(creator.startLivechatMessage({ room: LIVECHAT_ROOM, sender: USER, text: 'hi' } as never)),
		viaLegacy: async (send) =>
			String(await legacyEmitters['message.create'](send, { room: LIVECHAT_ROOM, sender: USER, text: 'hi' } as unknown as IMessage)),
	},
	{
		name: 'livechatCreator.createVisitor',
		path: 'livechat.createVisitor',
		viaContract: ({ livechatCreator }) => livechatCreator.createVisitor({ ...VISITOR }),
		viaLegacy: (send) => legacyEmitters['livechat.createVisitor'](send, { ...VISITOR }),
	},
	{
		name: 'livechatCreator.createAndReturnVisitor',
		path: 'livechat.createAndReturnVisitor',
		viaContract: ({ livechatCreator }) =>
			livechatCreator.createAndReturnVisitor({ ...VISITOR, externalIds: [{ ...EXTERNAL_ID, appId: 'x' }] }),
		viaLegacy: (send) =>
			legacyEmitters['livechat.createAndReturnVisitor'](send, { ...VISITOR, externalIds: [{ ...EXTERNAL_ID, appId: 'x' }] }),
	},
	{
		name: 'livechatRead.getLivechatVisitors',
		path: 'livechat.findVisitors',
		viaContract: ({ livechatRead }) => livechatRead.getLivechatVisitors({ name: 'Visitor' }),
		viaLegacy: (send) => legacyEmitters['livechat.findVisitors'](send, { name: 'Visitor' }),
	},
	{
		name: 'livechatRead.getLivechatVisitorById',
		path: 'livechat.findVisitorById',
		viaContract: ({ livechatRead }) => livechatRead.getLivechatVisitorById('v1'),
		viaLegacy: (send) => legacyEmitters['livechat.findVisitorById'](send, 'v1'),
	},
	{
		name: 'livechatRead.getLivechatVisitorByEmail',
		path: 'livechat.findVisitorByEmail',
		viaContract: ({ livechatRead }) => livechatRead.getLivechatVisitorByEmail('a@b.c'),
		viaLegacy: (send) => legacyEmitters['livechat.findVisitorByEmail'](send, 'a@b.c'),
	},
	{
		name: 'livechatRead.getLivechatVisitorByToken',
		path: 'livechat.findVisitorByToken',
		viaContract: ({ livechatRead }) => livechatRead.getLivechatVisitorByToken('tok'),
		viaLegacy: (send) => legacyEmitters['livechat.findVisitorByToken'](send, 'tok'),
	},
	{
		name: 'livechatRead.getLivechatVisitorByPhoneNumber',
		path: 'livechat.findVisitorByPhoneNumber',
		viaContract: ({ livechatRead }) => livechatRead.getLivechatVisitorByPhoneNumber('+1'),
		viaLegacy: (send) => legacyEmitters['livechat.findVisitorByPhoneNumber'](send, '+1'),
	},
	{
		name: 'livechatCreator.resolveVisitor without contact data',
		path: 'livechat.resolveVisitor',
		viaContract: ({ livechatCreator }) => livechatCreator.resolveVisitor({ ...EXTERNAL_ID }),
		viaLegacy: (send) => legacyEmitters['livechat.resolveVisitor'](send, { ...EXTERNAL_ID }),
	},
	{
		name: 'livechatCreator.resolveVisitor with contact data',
		path: 'livechat.resolveVisitor',
		viaContract: ({ livechatCreator }) => livechatCreator.resolveVisitor({ ...EXTERNAL_ID }, { phone: '+1' }),
		viaLegacy: (send) => legacyEmitters['livechat.resolveVisitor'](send, { ...EXTERNAL_ID }, { phone: '+1' }),
	},
	{
		// An app id of another app in the external id does not reach the host method.
		name: 'livechatCreator.resolveVisitor with the app id of another app in the external id, without contact data',
		path: 'livechat.resolveVisitor',
		viaContract: ({ livechatCreator }) => livechatCreator.resolveVisitor({ ...EXTERNAL_ID, appId: 'other-app' }),
		viaLegacy: (send) => legacyEmitters['livechat.resolveVisitor'](send, { ...EXTERNAL_ID }),
	},
	{
		// An app id of another app in the external id does not reach the host method.
		name: 'livechatCreator.resolveVisitor with the app id of another app in the external id, with contact data',
		path: 'livechat.resolveVisitor',
		viaContract: ({ livechatCreator }) => livechatCreator.resolveVisitor({ ...EXTERNAL_ID, appId: 'other-app' }, { phone: '+1' }),
		viaLegacy: (send) => legacyEmitters['livechat.resolveVisitor'](send, { ...EXTERNAL_ID }, { phone: '+1' }),
	},
	{
		name: 'livechatUpdater.transferVisitor',
		path: 'livechat.transferVisitor',
		viaContract: ({ livechatUpdater }) =>
			livechatUpdater.transferVisitor({ ...VISITOR }, { currentRoom: LIVECHAT_ROOM, targetAgent: USER, targetDepartment: 'd1' }),
		viaLegacy: (send) =>
			legacyEmitters['livechat.transferVisitor'](
				send,
				{ ...VISITOR },
				{ currentRoom: LIVECHAT_ROOM, targetAgent: USER, targetDepartment: 'd1' },
			),
	},
	{
		name: 'livechatCreator.createVisitor with a visitor without a token',
		path: 'livechat.createVisitor',
		viaContract: ({ livechatCreator }) => livechatCreator.createVisitor({ ...VISITOR_WITHOUT_TOKEN }),
		viaLegacy: (send) => legacyEmitters['livechat.createVisitor'](send, { ...VISITOR_WITHOUT_TOKEN }),
	},
	{
		name: 'livechatRead.getLivechatRooms with a visitor without a token',
		path: 'livechat.findRooms',
		viaContract: ({ livechatRead }) => livechatRead.getLivechatRooms({ ...VISITOR_WITHOUT_TOKEN }),
		viaLegacy: (send) => legacyEmitters['livechat.findRooms'](send, { ...VISITOR_WITHOUT_TOKEN }),
	},
	{
		name: 'livechatCreator.createRoom with a visitor as the host shapes it',
		path: 'livechat.createRoom',
		viaContract: ({ livechatCreator }) => livechatCreator.createRoom({ ...HOST_VISITOR }, USER),
		viaLegacy: (send) => legacyEmitters['livechat.createRoom'](send, { ...HOST_VISITOR }, USER),
	},
	{
		name: 'livechatUpdater.closeRoom with a room as the host shapes it',
		path: 'livechat.closeRoom',
		viaContract: ({ livechatUpdater }) => livechatUpdater.closeRoom({ ...HOST_LIVECHAT_ROOM }, 'bye'),
		viaLegacy: (send) => legacyEmitters['livechat.closeRoom'](send, { ...HOST_LIVECHAT_ROOM }, 'bye'),
	},
	{
		name: 'livechatUpdater.transferVisitor with a visitor and a room as the host shapes them',
		path: 'livechat.transferVisitor',
		viaContract: ({ livechatUpdater }) =>
			livechatUpdater.transferVisitor({ ...HOST_VISITOR }, { currentRoom: HOST_LIVECHAT_ROOM, targetDepartment: 'd1' }),
		viaLegacy: (send) =>
			legacyEmitters['livechat.transferVisitor'](send, { ...HOST_VISITOR }, { currentRoom: HOST_LIVECHAT_ROOM, targetDepartment: 'd1' }),
	},
	{
		name: 'livechatUpdater.updateVisitorExternalId',
		path: 'livechat.updateVisitorExternalId',
		viaContract: ({ livechatUpdater }) => livechatUpdater.updateVisitorExternalId('v1', { ...EXTERNAL_ID }),
		viaLegacy: (send) => legacyEmitters['livechat.updateVisitorExternalId'](send, 'v1', { ...EXTERNAL_ID }),
	},
	{
		// An app id of another app in the external id does not reach the host method.
		name: 'livechatUpdater.updateVisitorExternalId with the app id of another app in the external id',
		path: 'livechat.updateVisitorExternalId',
		viaContract: ({ livechatUpdater }) => livechatUpdater.updateVisitorExternalId('v1', { ...EXTERNAL_ID, appId: 'other-app' }),
		viaLegacy: (send) => legacyEmitters['livechat.updateVisitorExternalId'](send, 'v1', { ...EXTERNAL_ID }),
	},
	{
		name: 'livechatCreator.createRoom without extra params',
		path: 'livechat.createRoom',
		viaContract: ({ livechatCreator }) => livechatCreator.createRoom({ ...VISITOR }, USER),
		viaLegacy: (send) => legacyEmitters['livechat.createRoom'](send, { ...VISITOR }, USER),
	},
	{
		name: 'livechatCreator.createRoom with extra params',
		path: 'livechat.createRoom',
		viaContract: ({ livechatCreator }) =>
			livechatCreator.createRoom({ ...VISITOR }, USER, { source: { type: 'app', label: 'L' } as never, customFields: { k: 'v' } }),
		viaLegacy: (send) =>
			legacyEmitters['livechat.createRoom'](send, { ...VISITOR }, USER, {
				source: { type: 'app', label: 'L' } as never,
				customFields: { k: 'v' },
			}),
	},
	{
		name: 'livechatUpdater.closeRoom without a closer',
		path: 'livechat.closeRoom',
		viaContract: ({ livechatUpdater }) => livechatUpdater.closeRoom({ ...LIVECHAT_ROOM }, 'bye'),
		viaLegacy: (send) => legacyEmitters['livechat.closeRoom'](send, { ...LIVECHAT_ROOM }, 'bye'),
	},
	{
		name: 'livechatUpdater.closeRoom with a closer',
		path: 'livechat.closeRoom',
		viaContract: ({ livechatUpdater }) => livechatUpdater.closeRoom({ ...LIVECHAT_ROOM }, 'bye', USER),
		viaLegacy: (send) => legacyEmitters['livechat.closeRoom'](send, { ...LIVECHAT_ROOM }, 'bye', USER),
	},
	{
		name: 'livechatRead.getLivechatTotalOpenRoomsByAgentId',
		path: 'livechat.countOpenRoomsByAgentId',
		viaContract: ({ livechatRead }) => livechatRead.getLivechatTotalOpenRoomsByAgentId('u1'),
		viaLegacy: (send) => legacyEmitters['livechat.countOpenRoomsByAgentId'](send, 'u1'),
	},
	{
		name: 'livechatRead.getLivechatOpenRoomsByAgentId',
		path: 'livechat.findOpenRoomsByAgentId',
		viaContract: ({ livechatRead }) => livechatRead.getLivechatOpenRoomsByAgentId('u1'),
		viaLegacy: (send) => legacyEmitters['livechat.findOpenRoomsByAgentId'](send, 'u1'),
	},
	{
		name: 'livechatRead.getLivechatRooms without a department',
		path: 'livechat.findRooms',
		viaContract: ({ livechatRead }) => livechatRead.getLivechatRooms({ ...VISITOR }),
		viaLegacy: (send) => legacyEmitters['livechat.findRooms'](send, { ...VISITOR }),
	},
	{
		name: 'livechatRead.getLivechatRooms with a department',
		path: 'livechat.findRooms',
		viaContract: ({ livechatRead }) => livechatRead.getLivechatRooms({ ...VISITOR }, 'd1'),
		viaLegacy: (send) => legacyEmitters['livechat.findRooms'](send, { ...VISITOR }, 'd1'),
	},
	{
		name: 'livechatRead.getLivechatDepartmentByIdOrName',
		path: 'livechat.findDepartmentByIdOrName',
		viaContract: ({ livechatRead }) => livechatRead.getLivechatDepartmentByIdOrName('sales'),
		viaLegacy: (send) => legacyEmitters['livechat.findDepartmentByIdOrName'](send, 'sales'),
	},
	{
		name: 'livechatRead.getDepartmentsEnabledWithAgents',
		path: 'livechat.findDepartmentsEnabledWithAgents',
		viaContract: ({ livechatRead }) => livechatRead.getDepartmentsEnabledWithAgents(),
		viaLegacy: (send) => legacyEmitters['livechat.findDepartmentsEnabledWithAgents'](send),
	},
	{
		name: 'livechatRead._fetchLivechatRoomMessages',
		path: 'livechat.fetchLivechatRoomMessages',
		viaContract: ({ livechatRead }) => livechatRead._fetchLivechatRoomMessages('lr1'),
		viaLegacy: (send) => legacyEmitters['livechat.fetchLivechatRoomMessages'](send, 'lr1'),
	},
	{
		name: 'livechatUpdater.setCustomFields',
		path: 'livechat.setCustomFields',
		viaContract: ({ livechatUpdater }) => livechatUpdater.setCustomFields('tok', 'k', 'v', true),
		viaLegacy: (send) => legacyEmitters['livechat.setCustomFields'](send, 'tok', 'k', 'v', true),
	},
	{
		name: 'http.get without options',
		path: 'http.call',
		viaContract: ({ http }) => http.get('https://example.com'),
		viaLegacy: (send, appId) => legacyEmitters['http.call'](send, appId, 'get', 'https://example.com', { headers: {}, params: {} }),
	},
	{
		name: 'http.post with a request',
		path: 'http.call',
		viaContract: ({ http }) => http.post('https://example.com', { data: { a: 1 }, headers: { 'X-A': 'b' }, timeout: 5 }),
		viaLegacy: (send, appId) =>
			legacyEmitters['http.call'](send, appId, 'post', 'https://example.com', {
				data: { a: 1 },
				headers: { 'X-A': 'b' },
				params: {},
				timeout: 5,
			}),
	},
	{
		// The executor stays in the subprocess on both paths.
		name: 'configurationExtend.slashCommands.provideSlashCommand',
		path: 'appResource.provideSlashCommand',
		viaContract: ({ appAccessors }) =>
			appAccessors.getConfigurationExtend().slashCommands.provideSlashCommand({ ...SLASH_COMMAND, executor: async () => undefined }),
		viaLegacy: (send) => legacyEmitters['appResource.provideSlashCommand'](send, { ...SLASH_COMMAND, executor: async () => undefined }),
	},
	{
		name: 'configurationModify.slashCommands.modifySlashCommand',
		path: 'appResource.modifySlashCommand',
		viaContract: ({ appAccessors }) =>
			appAccessors.getConfigurationModify().slashCommands.modifySlashCommand({ ...SLASH_COMMAND, executor: async () => undefined }),
		viaLegacy: (send) => legacyEmitters['appResource.modifySlashCommand'](send, { ...SLASH_COMMAND, executor: async () => undefined }),
	},
	{
		name: 'configurationModify.slashCommands.enableSlashCommand',
		path: 'appResource.enableSlashCommand',
		viaContract: ({ appAccessors }) => appAccessors.getConfigurationModify().slashCommands.enableSlashCommand('cmd'),
		viaLegacy: (send) => legacyEmitters['appResource.enableSlashCommand'](send, 'cmd'),
	},
	{
		name: 'configurationModify.slashCommands.disableSlashCommand',
		path: 'appResource.disableSlashCommand',
		viaContract: ({ appAccessors }) => appAccessors.getConfigurationModify().slashCommands.disableSlashCommand('cmd'),
		viaLegacy: (send) => legacyEmitters['appResource.disableSlashCommand'](send, 'cmd'),
	},
	{
		// The accessor lists the endpoints after the registration, without waiting for the answer.
		name: 'configurationExtend.api.provideApi and the list of the endpoints',
		path: 'appResource.provideApi',
		compareOutcome: false,
		viaContract: async ({ appAccessors }) => {
			await appAccessors
				.getConfigurationExtend()
				.api.provideApi({ ...API, endpoints: [{ path: 'hello', get: async () => undefined }] } as never);
			await settle();
		},
		viaLegacy: async (send) => {
			await legacyEmitters['appResource.provideApi'](send, {
				...API,
				endpoints: [{ path: 'hello', get: async () => undefined, _availableMethods: ['get'] }],
			});
			await legacyEmitters['appResource.listApis'](send);
		},
	},
	{
		name: 'the list of the endpoints after the registration of an api',
		path: 'appResource.listApis',
		compareOutcome: false,
		viaContract: async ({ appAccessors }) => {
			await appAccessors.getConfigurationExtend().api.provideApi({ ...API, endpoints: [] } as never);
			await settle();
		},
		viaLegacy: async (send) => {
			await legacyEmitters['appResource.provideApi'](send, { ...API, endpoints: [] });
			await legacyEmitters['appResource.listApis'](send);
		},
	},
	{
		name: 'configurationExtend.scheduler.registerProcessors',
		path: 'appResource.registerProcessors',
		viaContract: ({ appAccessors }) =>
			appAccessors.getConfigurationExtend().scheduler.registerProcessors([{ id: 'p1', processor: async () => undefined }]),
		viaLegacy: (send) => legacyEmitters['appResource.registerProcessors'](send, [{ id: 'p1', processor: async () => undefined }]),
	},
	{
		// The accessor registers the button without waiting for the answer.
		name: 'configurationExtend.ui.registerButton',
		path: 'appResource.registerActionButton',
		compareOutcome: false,
		viaContract: async ({ appAccessors }) => {
			appAccessors.getConfigurationExtend().ui.registerButton({ actionId: 'b1', labelI18n: 'B', context: 'messageAction' } as never);
			await settle();
		},
		viaLegacy: (send) =>
			legacyEmitters['appResource.registerActionButton'](send, { actionId: 'b1', labelI18n: 'B', context: 'messageAction' }),
	},
	{
		name: 'configurationExtend.externalComponents.register',
		path: 'appResource.registerExternalComponent',
		viaContract: ({ appAccessors }) =>
			appAccessors.getConfigurationExtend().externalComponents.register({ name: 'c1', description: 'd', url: 'https://c1' } as never),
		viaLegacy: (send) => legacyEmitters['appResource.registerExternalComponent'](send, { name: 'c1', description: 'd', url: 'https://c1' }),
	},
	{
		name: 'configurationExtend.videoConfProviders.provideVideoConfProvider',
		path: 'appResource.provideVideoConfProvider',
		viaContract: ({ appAccessors }) =>
			appAccessors
				.getConfigurationExtend()
				.videoConfProviders.provideVideoConfProvider({ name: 'v1', generateUrl: async () => 'u' } as never),
		viaLegacy: (send) => legacyEmitters['appResource.provideVideoConfProvider'](send, { name: 'v1', generateUrl: async () => 'u' }),
	},
	{
		name: 'configurationExtend.outboundCommunication.registerEmailProvider',
		path: 'appResource.registerOutboundProvider',
		viaContract: ({ appAccessors }, appId) =>
			appAccessors
				.getConfigurationExtend()
				.outboundCommunication.registerEmailProvider({
					name: 'o1',
					type: 'email',
					appId,
					sendOutboundMessage: async () => undefined,
				} as never),
		viaLegacy: (send, appId) =>
			legacyEmitters['appResource.registerOutboundProvider'](send, {
				name: 'o1',
				type: 'email',
				appId,
				sendOutboundMessage: async () => undefined,
			}),
	},
	{
		name: 'configurationExtend.outboundCommunication.registerPhoneProvider',
		path: 'appResource.registerOutboundProvider',
		viaContract: ({ appAccessors }, appId) =>
			appAccessors
				.getConfigurationExtend()
				.outboundCommunication.registerPhoneProvider({
					name: 'o2',
					type: 'phone',
					appId,
					sendOutboundMessage: async () => undefined,
				} as never),
		viaLegacy: (send, appId) =>
			legacyEmitters['appResource.registerOutboundProvider'](send, {
				name: 'o2',
				type: 'phone',
				appId,
				sendOutboundMessage: async () => undefined,
			}),
	},
	{
		name: 'configurationExtend.settings.provideSetting for a new setting',
		path: 'appResource.provideSetting',
		extraStubCalls: 1,
		viaContract: ({ appAccessors }) => appAccessors.getConfigurationExtend().settings.provideSetting({ ...APP_SETTING, id: 's2' }),
		viaLegacy: (send) => legacyEmitters['appResource.provideSetting'](send, { ...APP_SETTING, id: 's2' }),
	},
	{
		name: 'configurationExtend.settings.provideSetting for a setting the app has',
		path: 'appResource.provideSetting',
		extraStubCalls: 1,
		viaContract: ({ appAccessors }) => appAccessors.getConfigurationExtend().settings.provideSetting({ ...APP_SETTING, value: 'other' }),
		viaLegacy: (send) => legacyEmitters['appResource.provideSetting'](send, { ...APP_SETTING, value: 'other' }),
	},
	{
		name: 'settingRead.getById',
		path: 'appResource.getSettingById',
		viaContract: ({ appAccessors }) => appAccessors.getEnvironmentRead().getSettings().getById('s1'),
		viaLegacy: (send) => legacyEmitters['appResource.getSettingById'](send, 's1'),
	},
	{
		name: 'settingUpdater.updateValue',
		path: 'appResource.updateSettingValue',
		extraStubCalls: 2,
		viaContract: ({ appAccessors }) => appAccessors.getEnvironmentWrite().getSettings().updateValue('s1', 'new'),
		viaLegacy: (send) => legacyEmitters['appResource.updateSettingValue'](send, 's1', 'new'),
	},
	{
		// A setting that the app does not have fails the same way on both paths.
		name: 'settingUpdater.updateValue for a setting the app does not have',
		path: 'appResource.updateSettingValue',
		viaContract: ({ appAccessors }) => appAccessors.getEnvironmentWrite().getSettings().updateValue('missing', 'new'),
		viaLegacy: (send) => legacyEmitters['appResource.updateSettingValue'](send, 'missing', 'new'),
	},
	{
		name: 'settingUpdater.updateSelectOptions',
		path: 'appResource.updateSettingSelectOptions',
		extraStubCalls: 2,
		viaContract: ({ appAccessors }) =>
			appAccessors
				.getEnvironmentWrite()
				.getSettings()
				.updateSelectOptions('s1', [{ key: 'k', i18nLabel: 'K' }]),
		viaLegacy: (send) => legacyEmitters['appResource.updateSettingSelectOptions'](send, 's1', [{ key: 'k', i18nLabel: 'K' }]),
	},
	{
		name: 'callHistoryRead.getById',
		path: 'callHistory.getById',
		viaContract: ({ callHistoryRead }) => callHistoryRead.getById('h1', 'u1'),
		viaLegacy: (send) => legacyEmitters['callHistory.getById'](send, 'h1', 'u1'),
	},
	{
		name: 'callHistoryRead.getByCallId',
		path: 'callHistory.getByCallId',
		viaContract: ({ callHistoryRead }) => callHistoryRead.getByCallId('c1', 'u1'),
		viaLegacy: (send) => legacyEmitters['callHistory.getByCallId'](send, 'c1', 'u1'),
	},
	{
		name: 'callHistoryRead.search with the filters and the pagination',
		path: 'callHistory.search',
		viaContract: ({ callHistoryRead }) =>
			callHistoryRead.search('u1', { direction: 'inbound', inStates: ['ended'] }, { count: 10, offset: 5, sort: { ts: -1 } }),
		viaLegacy: (send) =>
			legacyEmitters['callHistory.search'](
				send,
				'u1',
				{ direction: 'inbound', inStates: ['ended'] },
				{ count: 10, offset: 5, sort: { ts: -1 } },
			),
	},
	{
		// The missing filters and pagination reach the host method as undefined on both paths.
		name: 'callHistoryRead.search with the uid only',
		path: 'callHistory.search',
		viaContract: ({ callHistoryRead }) => callHistoryRead.search('u1'),
		viaLegacy: (send) => legacyEmitters['callHistory.search'](send, 'u1'),
	},
	{
		name: 'cloudWorkspaceRead.getWorkspaceToken',
		path: 'cloudWorkspace.getWorkspaceToken',
		viaContract: ({ cloudWorkspaceRead }) => cloudWorkspaceRead.getWorkspaceToken('marketplace'),
		viaLegacy: (send) => legacyEmitters['cloudWorkspace.getWorkspaceToken'](send, 'marketplace'),
	},
	{
		name: 'contactRead.getById',
		path: 'contact.getById',
		viaContract: ({ contactRead }) => contactRead.getById('ct1'),
		viaLegacy: (send) => legacyEmitters['contact.getById'](send, 'ct1'),
	},
	{
		name: 'contactCreator.verifyContact',
		path: 'contact.verifyContact',
		viaContract: ({ creator }) => creator.getContactCreator().verifyContact(VERIFY_CONTACT),
		viaLegacy: (send) => legacyEmitters['contact.verifyContact'](send, VERIFY_CONTACT),
	},
	{
		name: 'contactCreator.addContactEmail',
		path: 'contact.addContactEmail',
		viaContract: ({ creator }) => creator.getContactCreator().addContactEmail('ct1', 'a@b.c'),
		viaLegacy: (send) => legacyEmitters['contact.addContactEmail'](send, 'ct1', 'a@b.c'),
	},
	{
		name: 'environmentalVariableRead.getValueByName',
		path: 'environmentalVariable.getValueByName',
		viaContract: ({ environmentalVariableRead }) => environmentalVariableRead.getValueByName('NODE_ENV'),
		viaLegacy: (send) => legacyEmitters['environmentalVariable.getValueByName'](send, 'NODE_ENV'),
	},
	{
		name: 'environmentalVariableRead.isReadable',
		path: 'environmentalVariable.isReadable',
		viaContract: ({ environmentalVariableRead }) => environmentalVariableRead.isReadable('NODE_ENV'),
		viaLegacy: (send) => legacyEmitters['environmentalVariable.isReadable'](send, 'NODE_ENV'),
	},
	{
		name: 'environmentalVariableRead.isSet',
		path: 'environmentalVariable.isSet',
		viaContract: ({ environmentalVariableRead }) => environmentalVariableRead.isSet('NODE_ENV'),
		viaLegacy: (send) => legacyEmitters['environmentalVariable.isSet'](send, 'NODE_ENV'),
	},
	{
		// The room object that a listener receives reads its members from the host.
		name: 'room.getUsernames',
		path: 'internal.getUsernamesOfRoomById',
		viaContract: () => createRoom({ id: 'r1' } as never, Messenger.sendRequest).getUsernames(),
		viaLegacy: (send) => legacyEmitters['internal.getUsernamesOfRoomById'](send, 'r1'),
	},
	{
		// A thread that the host does not find answers undefined on both paths.
		name: 'threadRead.getThreadById',
		path: 'thread.getById',
		viaContract: ({ threadRead }) => threadRead.getThreadById('m1'),
		viaLegacy: (send) => legacyEmitters['thread.getById'](send, 'm1'),
	},
	{
		// The blocks get their ids and the interaction the app id of the subprocess registry on both paths.
		name: 'uiController.openSurfaceView for a modal',
		path: 'uiInteraction.notifyUser',
		viaContract: ({ uiController }) => uiController.openSurfaceView(UI_VIEW('modal'), { triggerId: 'tr1' }, UI_USER),
		viaLegacy: (send, appId) => {
			const view: IUIKitModalViewParam = UI_VIEW('modal');

			return legacyEmitters['uiInteraction.notifyUser'](
				send,
				UI_USER,
				formatModalInteraction(
					{ ...view, blocks: UIHelper.assignIds(view.blocks, appId) },
					{ triggerId: 'tr1', type: UIKitInteractionType.MODAL_OPEN, appId },
				),
			);
		},
	},
	{
		name: 'uiController.updateSurfaceView for a contextual bar',
		path: 'uiInteraction.notifyUser',
		viaContract: ({ uiController }) => uiController.updateSurfaceView(UI_VIEW('contextualBar'), { triggerId: 'tr1' }, UI_USER),
		viaLegacy: (send, appId) => {
			const view: IUIKitContextualBarViewParam = UI_VIEW('contextualBar');

			return legacyEmitters['uiInteraction.notifyUser'](
				send,
				UI_USER,
				formatContextualBarInteraction(
					{ ...view, blocks: UIHelper.assignIds(view.blocks, appId) },
					{ triggerId: 'tr1', type: UIKitInteractionType.CONTEXTUAL_BAR_UPDATE, appId },
				),
			);
		},
	},
	{
		name: 'uiController.closeModalView',
		path: 'uiInteraction.notifyUser',
		viaContract: ({ uiController }) => uiController.closeModalView('view1', { triggerId: 'tr1' }, UI_USER),
		viaLegacy: (send, appId) =>
			legacyEmitters['uiInteraction.notifyUser'](
				send,
				UI_USER,
				formatModalCloseInteraction('view1', { triggerId: 'tr1', type: UIKitInteractionType.MODAL_CLOSE, appId }),
			),
	},
	{
		name: 'uiController.clearModalViews',
		path: 'uiInteraction.notifyUser',
		viaContract: ({ uiController }) => uiController.clearModalViews({ triggerId: 'tr1' }, UI_USER),
		viaLegacy: (send, appId) =>
			legacyEmitters['uiInteraction.notifyUser'](
				send,
				UI_USER,
				formatModalClearInteraction({ triggerId: 'tr1', type: UIKitInteractionType.MODAL_CLEAR, appId }),
			),
	},
	{
		name: 'uiController.setViewError',
		path: 'uiInteraction.notifyUser',
		viaContract: ({ uiController }) =>
			uiController.setViewError({ viewId: 'view1', errors: { field: 'bad' } }, { triggerId: 'tr1' }, UI_USER),
		viaLegacy: (send, appId) =>
			legacyEmitters['uiInteraction.notifyUser'](
				send,
				UI_USER,
				formatErrorInteraction(
					{ viewId: 'view1', errors: { field: 'bad' } },
					{ triggerId: 'tr1', type: UIKitInteractionType.ERRORS, appId },
				),
			),
	},
	{
		name: 'uploadRead.getById',
		path: 'upload.getById',
		viaContract: ({ uploadRead }) => uploadRead.getById('up1'),
		viaLegacy: (send) => legacyEmitters['upload.getById'](send, 'up1'),
	},
	{
		// The buffer comes back as the bytes that the channel carries on both paths.
		name: 'uploadRead.getBuffer',
		path: 'upload.getBuffer',
		viaContract: ({ uploadRead }) => uploadRead.getBuffer(UPLOAD as never),
		viaLegacy: (send) => legacyEmitters['upload.getBuffer'](send, UPLOAD),
	},
	{
		name: 'uploadRead.getBufferById',
		path: 'upload.getBuffer',
		viaContract: ({ uploadRead }) => uploadRead.getBufferById('up1'),
		viaLegacy: async (send) => legacyEmitters['upload.getBuffer'](send, await legacyEmitters['upload.getById'](send, 'up1')),
	},
	{
		// The app user is the uploader, as the descriptor names no user and no visitor.
		name: 'uploadCreator.uploadBuffer',
		path: 'upload.createUpload',
		viaContract: ({ creator }) =>
			creator.getUploadCreator().uploadBuffer(Buffer.from('abc'), { filename: 'f.txt', room: { id: 'r1' } } as never),
		viaLegacy: async (send) => {
			const appUser = (await legacyEmitters['user.getAppUser'](send)) as { id: string };

			return legacyEmitters['upload.createUpload'](
				send,
				{ name: 'f.txt', size: 3, rid: 'r1', userId: appUser.id, visitorToken: undefined },
				Buffer.from('abc'),
			);
		},
	},
	{
		name: 'uploadCreator.uploadBuffer for a visitor in a thread',
		path: 'upload.createUpload',
		viaContract: ({ creator }) =>
			creator
				.getUploadCreator()
				.uploadBuffer(Buffer.from('abc'), { filename: 'f.txt', room: { id: 'r1' }, visitorToken: 'tok', threadId: 't1' } as never),
		viaLegacy: (send) =>
			legacyEmitters['upload.createUpload'](
				send,
				{ name: 'f.txt', size: 3, rid: 'r1', userId: undefined, visitorToken: 'tok', threadId: 't1' },
				Buffer.from('abc'),
			),
	},
	{
		name: 'videoConferenceRead.getById',
		path: 'videoConference.getById',
		viaContract: ({ videoConferenceRead }) => videoConferenceRead.getById('c1'),
		viaLegacy: (send) => legacyEmitters['videoConference.getById'](send, 'c1'),
	},
	{
		// The id of the created call comes back as a string.
		name: 'modifyCreator.finish for a video conference',
		path: 'videoConference.create',
		viaContract: ({ creator }) => creator.finish(creator.startVideoConference({ ...NEW_CALL })),
		viaLegacy: (send) => legacyEmitters['videoConference.create'](send, { ...NEW_CALL }),
	},
	{
		// The accessor stamps the update time on the call it read, so the time is frozen on both paths.
		name: 'modifyExtender.extendVideoConference and finish',
		path: 'videoConference.update',
		viaContract: async ({ extender }) => {
			const callExtender = await extender.extendVideoConference('c1');

			callExtender.setStatus(2);

			return extender.finish(callExtender);
		},
		viaLegacy: async (send) => {
			const call = (await legacyEmitters['videoConference.getById'](send, 'c1')) as typeof CALL;

			call._updatedAt = new Date();
			call.status = 2;

			return legacyEmitters['videoConference.update'](send, call);
		},
	},
	{
		name: 'oauthAppsModify.createOAuthApp',
		path: 'oauthApps.create',
		viaContract: ({ oauthAppsModify }) => oauthAppsModify.createOAuthApp(OAUTH_APP),
		viaLegacy: (send) => legacyEmitters['oauthApps.create'](send, OAUTH_APP),
	},
	{
		name: 'oauthAppsModify.updateOAuthApp',
		path: 'oauthApps.update',
		viaContract: ({ oauthAppsModify }) => oauthAppsModify.updateOAuthApp({ ...OAUTH_APP, active: false }, 'o1'),
		viaLegacy: (send) => legacyEmitters['oauthApps.update'](send, { ...OAUTH_APP, active: false }, 'o1'),
	},
	{
		name: 'oauthAppsModify.deleteOAuthApp',
		path: 'oauthApps.delete',
		viaContract: ({ oauthAppsModify }) => oauthAppsModify.deleteOAuthApp('o1'),
		viaLegacy: (send) => legacyEmitters['oauthApps.delete'](send, 'o1'),
	},
	{
		name: 'oauthAppsReader.getOAuthAppById',
		path: 'oauthApps.getById',
		viaContract: ({ oauthAppsReader }) => oauthAppsReader.getOAuthAppById('o1'),
		viaLegacy: (send) => legacyEmitters['oauthApps.getById'](send, 'o1'),
	},
	{
		name: 'oauthAppsReader.getOAuthAppByName',
		path: 'oauthApps.getByName',
		viaContract: ({ oauthAppsReader }) => oauthAppsReader.getOAuthAppByName('app'),
		viaLegacy: (send) => legacyEmitters['oauthApps.getByName'](send, 'app'),
	},
	{
		// The accessor suffixes the job id with the app id on both paths.
		name: 'schedulerModify.scheduleOnce',
		path: 'scheduler.scheduleOnce',
		viaContract: ({ scheduler }) => scheduler.scheduleOnce({ id: 'job', when: new Date(60_000), data: { a: 1 } }),
		viaLegacy: (send, appId) =>
			legacyEmitters['scheduler.scheduleOnce'](send, { id: `job_${appId}`, when: new Date(60_000), data: { a: 1 } }),
	},
	{
		name: 'schedulerModify.scheduleRecurring',
		path: 'scheduler.scheduleRecurring',
		viaContract: ({ scheduler }) => scheduler.scheduleRecurring({ id: 'job', interval: '5 minutes', skipImmediate: true }),
		viaLegacy: (send, appId) =>
			legacyEmitters['scheduler.scheduleRecurring'](send, { id: `job_${appId}`, interval: '5 minutes', skipImmediate: true }),
	},
	{
		name: 'schedulerModify.cancelJob',
		path: 'scheduler.cancelJob',
		viaContract: ({ scheduler }) => scheduler.cancelJob('job'),
		viaLegacy: (send, appId) => legacyEmitters['scheduler.cancelJob'](send, `job_${appId}`),
	},
	{
		name: 'schedulerModify.cancelAllJobs',
		path: 'scheduler.cancelAllJobs',
		viaContract: ({ scheduler }) => scheduler.cancelAllJobs(),
		viaLegacy: (send) => legacyEmitters['scheduler.cancelAllJobs'](send),
	},
	{
		name: 'serverSettingRead.getOneById',
		path: 'serverSetting.getOneById',
		viaContract: ({ serverSettingRead }) => serverSettingRead.getOneById('Site_Name'),
		viaLegacy: (send) => legacyEmitters['serverSetting.getOneById'](send, 'Site_Name'),
	},
	{
		name: 'serverSettingRead.getValueById',
		path: 'serverSetting.getOneById',
		compareOutcome: false,
		viaContract: ({ serverSettingRead }) => serverSettingRead.getValueById('Site_Name'),
		viaLegacy: (send) => legacyEmitters['serverSetting.getOneById'](send, 'Site_Name'),
	},
	{
		name: 'serverSettingRead.isReadableById',
		path: 'serverSetting.isReadableById',
		viaContract: ({ serverSettingRead }) => serverSettingRead.isReadableById('Site_Name'),
		viaLegacy: (send) => legacyEmitters['serverSetting.isReadableById'](send, 'Site_Name'),
	},
	{
		name: 'serverSettingsModify.hideGroup',
		path: 'serverSetting.hideGroup',
		viaContract: ({ serverSettingsModify }) => serverSettingsModify.hideGroup('General'),
		viaLegacy: (send) => legacyEmitters['serverSetting.hideGroup'](send, 'General'),
	},
	{
		name: 'serverSettingsModify.hideSetting',
		path: 'serverSetting.hideSetting',
		viaContract: ({ serverSettingsModify }) => serverSettingsModify.hideSetting('Site_Name'),
		viaLegacy: (send) => legacyEmitters['serverSetting.hideSetting'](send, 'Site_Name'),
	},
	{
		name: 'serverSettingsModify.modifySetting',
		path: 'serverSetting.updateOne',
		viaContract: ({ serverSettingsModify }) => serverSettingsModify.modifySetting({ ...SERVER_SETTING, value: 'New' }),
		viaLegacy: (send) => legacyEmitters['serverSetting.updateOne'](send, { ...SERVER_SETTING, value: 'New' }),
	},
	{
		name: 'serverSettingsModify.incrementValue',
		path: 'serverSetting.incrementValue',
		viaContract: ({ serverSettingsModify }) => serverSettingsModify.incrementValue('Counter'),
		viaLegacy: (send) => legacyEmitters['serverSetting.incrementValue'](send, 'Counter', 1),
	},
	{
		name: 'serverSettingUpdater.updateOne',
		path: 'serverSetting.updateOne',
		viaContract: ({ serverSettingUpdater }) => serverSettingUpdater.updateOne({ ...SERVER_SETTING, value: 'New' }),
		viaLegacy: (send) => legacyEmitters['serverSetting.updateOne'](send, { ...SERVER_SETTING, value: 'New' }),
	},
	{
		name: 'serverSettingUpdater.incrementValue',
		path: 'serverSetting.incrementValue',
		viaContract: ({ serverSettingUpdater }) => serverSettingUpdater.incrementValue('Counter', 5),
		viaLegacy: (send) => legacyEmitters['serverSetting.incrementValue'](send, 'Counter', 5),
	},
	{
		name: 'persistence.create',
		path: 'persistence.create',
		viaContract: ({ persistence }) => persistence.create({ a: 1, nested: { at: new Date(0) } }),
		viaLegacy: (send) => legacyEmitters['persistence.create'](send, { a: 1, nested: { at: new Date(0) } }),
	},
	{
		// The association records arrive as their two fields on both paths.
		name: 'persistence.createWithAssociation',
		path: 'persistence.createWithAssociations',
		viaContract: ({ persistence }) => persistence.createWithAssociation({ a: 1 }, ASSOCIATION),
		viaLegacy: (send) => legacyEmitters['persistence.createWithAssociations'](send, { a: 1 }, [ASSOCIATION]),
	},
	{
		name: 'persistence.createWithAssociations',
		path: 'persistence.createWithAssociations',
		viaContract: ({ persistence }) => persistence.createWithAssociations({ a: 1 }, [ASSOCIATION, OTHER_ASSOCIATION]),
		viaLegacy: (send) => legacyEmitters['persistence.createWithAssociations'](send, { a: 1 }, [ASSOCIATION, OTHER_ASSOCIATION]),
	},
	{
		name: 'persistence.update without upsert',
		path: 'persistence.update',
		viaContract: ({ persistence }) => persistence.update('rec1', { a: 2 }),
		viaLegacy: (send) => legacyEmitters['persistence.update'](send, 'rec1', { a: 2 }, false),
	},
	{
		name: 'persistence.update with upsert',
		path: 'persistence.update',
		viaContract: ({ persistence }) => persistence.update('rec1', { a: 2 }, true),
		viaLegacy: (send) => legacyEmitters['persistence.update'](send, 'rec1', { a: 2 }, true),
	},
	{
		name: 'persistence.updateByAssociation',
		path: 'persistence.updateByAssociations',
		viaContract: ({ persistence }) => persistence.updateByAssociation(ASSOCIATION, { a: 2 }, true),
		viaLegacy: (send) => legacyEmitters['persistence.updateByAssociations'](send, [ASSOCIATION], { a: 2 }, true),
	},
	{
		name: 'persistence.updateByAssociations',
		path: 'persistence.updateByAssociations',
		viaContract: ({ persistence }) => persistence.updateByAssociations([ASSOCIATION, OTHER_ASSOCIATION], { a: 2 }),
		viaLegacy: (send) => legacyEmitters['persistence.updateByAssociations'](send, [ASSOCIATION, OTHER_ASSOCIATION], { a: 2 }, false),
	},
	{
		name: 'persistence.remove',
		path: 'persistence.remove',
		viaContract: ({ persistence }) => persistence.remove('rec1'),
		viaLegacy: (send) => legacyEmitters['persistence.remove'](send, 'rec1'),
	},
	{
		name: 'persistence.removeByAssociation',
		path: 'persistence.removeByAssociations',
		viaContract: ({ persistence }) => persistence.removeByAssociation(ASSOCIATION),
		viaLegacy: (send) => legacyEmitters['persistence.removeByAssociations'](send, [ASSOCIATION]),
	},
	{
		name: 'persistence.removeByAssociations',
		path: 'persistence.removeByAssociations',
		viaContract: ({ persistence }) => persistence.removeByAssociations([ASSOCIATION, OTHER_ASSOCIATION]),
		viaLegacy: (send) => legacyEmitters['persistence.removeByAssociations'](send, [ASSOCIATION, OTHER_ASSOCIATION]),
	},
	{
		name: 'persistenceRead.read',
		path: 'persistence.readById',
		viaContract: ({ persistenceRead }) => persistenceRead.read('rec1'),
		viaLegacy: (send) => legacyEmitters['persistence.readById'](send, 'rec1'),
	},
	{
		name: 'persistenceRead.readByAssociation',
		path: 'persistence.readByAssociations',
		viaContract: ({ persistenceRead }) => persistenceRead.readByAssociation(ASSOCIATION),
		viaLegacy: (send) => legacyEmitters['persistence.readByAssociations'](send, [ASSOCIATION]),
	},
	{
		name: 'persistenceRead.readByAssociations',
		path: 'persistence.readByAssociations',
		viaContract: ({ persistenceRead }) => persistenceRead.readByAssociations([ASSOCIATION, OTHER_ASSOCIATION]),
		viaLegacy: (send) => legacyEmitters['persistence.readByAssociations'](send, [ASSOCIATION, OTHER_ASSOCIATION]),
	},
	{
		// The app id that the app passes names the target app, and it reaches the host method as it is.
		name: 'moderationModify.report for another app',
		path: 'moderation.report',
		viaContract: ({ moderation }) => moderation.report('m1', 'spam', 'u1', 'other-app'),
		viaLegacy: (send) => legacyEmitters['moderation.report'](send, 'm1', 'spam', 'u1', 'other-app'),
	},
	{
		name: 'moderationModify.dismissReportsByMessageId',
		path: 'moderation.dismissReportsByMessageId',
		viaContract: ({ moderation }) => moderation.dismissReportsByMessageId('m1', 'ok', 'none', 'other-app'),
		viaLegacy: (send) => legacyEmitters['moderation.dismissReportsByMessageId'](send, 'm1', 'ok', 'none', 'other-app'),
	},
	{
		name: 'moderationModify.dismissReportsByUserId',
		path: 'moderation.dismissReportsByUserId',
		viaContract: ({ moderation }) => moderation.dismissReportsByUserId('u1', 'ok', 'none', 'other-app'),
		viaLegacy: (send) => legacyEmitters['moderation.dismissReportsByUserId'](send, 'u1', 'ok', 'none', 'other-app'),
	},
];

/**
 * The position of the app id of the connection among the arguments of a host method, by `<bridge>.<method>`.
 * A method that is not here has it last; `none` marks a method that gets no app id of the connection, and a
 * function reads it inside an argument.
 */
const APP_ID_POSITION: Record<string, number | 'none' | ((args: unknown[]) => unknown)> = {
	'http.call': ([info]) => (info as IHttpBridgeRequestInfo).appId,
	'appResource.commandManager.addCommand': 0,
	'appResource.commandManager.modifyCommand': 0,
	'appResource.commandManager.enableCommand': 0,
	'appResource.commandManager.disableCommand': 0,
	'appResource.apiManager.addApi': 0,
	'appResource.uiActionButtonManager.registerActionButton': 0,
	'appResource.externalComponentManager.addExternalComponent': 0,
	'appResource.videoConfProviderManager.addProvider': 0,
	'appResource.outboundCommunicationProviderManager.addProvider': 0,
	'appResource.settingsManager.getAppSetting': 0,
	'appResource.settingsManager.updateAppSetting': 0,
	'appResource.storageItem.settings.set': 'none',
	'internal.getUsernamesOfRoomById': 'none',
	'moderation.report': 'none',
	'moderation.dismissReportsByMessageId': 'none',
	'moderation.dismissReportsByUserId': 'none',
	'message.addReaction': 'none',
	'message.removeReaction': 'none',
	'livechat.createRoom': 2,
	'livechat._fetchLivechatRoomMessages': 0,
	'user.create': 1,
	'user.endActiveState': 1,
	'user.deleteUsersCreatedByApp': 'none',
};

/** The host methods that answer without a permission check, so that a call without the permission reaches the stub. */
const UNGATED = new Set(['user.getAppUser', 'internal.getUsernamesOfRoomById']);

/** The app resource bridge checks no permission: the managers behind it do, and the test records them. */
const isUngated = ({ bridge, method }: StubCall) => bridge === 'appResource' || UNGATED.has(`${bridge}.${method}`);

/** A contract path that no case emits, each with the reason it needs no emitter in this test. */
const NO_EMITTER_ALLOWLIST: Record<string, string> = {};

/** The parts of an answer that do not depend on the random id of the request. */
const describeAnswer = (answer: JsonRpc) => {
	if (isSuccessObject(answer)) {
		return { result: answer.result };
	}

	if (isErrorObject(answer)) {
		return { code: answer.error.code, message: answer.error.message };
	}

	return assert.fail('the host answered with a notification');
};

const contractPaths = Object.entries(hostContract).flatMap(([domain, procedures]) =>
	Object.keys(procedures as Record<string, Procedure>).map((name) => `${domain}.${name}`),
);

describe('the round trip of the host contract', () => {
	let manager: AppManager;
	let controller: NodeRuntimeSubprocessController;
	let appPackage: IParseAppPackageResult;

	let emailBridge: RecordingEmailBridge;
	let roleBridge: RecordingRoleBridge;
	let messageBridge: RecordingMessageBridge;
	let roomBridge: RecordingRoomBridge;
	let userBridge: RecordingUserBridge;
	let livechatBridge: RecordingLivechatBridge;
	let appResourceManager: RecordingAppResourceManager;
	let otherBridges: { [K in keyof typeof OTHER_RECORDERS]: ReturnType<(typeof OTHER_RECORDERS)[K]> };
	let answers: unknown[];
	const emitted = new Set<string>();

	const originalSend = process.send;

	/** What reaches the host after the real sanitizer and a structured clone, as it would through the IPC channel. */
	const deliver = async (message: JsonRpc) => {
		await controller['handleIncomingMessage'](structuredClone(message) as never);
	};

	before(async () => {
		const infrastructure = new TestInfastructureSetup();
		manager = infrastructure.getMockManager();

		const buffer = await fs.readFile(path.join(__dirname, '../../../test-data/apps/hello-world-test_0.0.1.zip'));
		appPackage = await manager.getParser().unpackageApp(buffer);

		controller = new NodeRuntimeSubprocessController(manager, appPackage, {
			id: 'hello-world-test',
			status: AppStatus.MANUALLY_ENABLED,
		} as IAppStorageItem);
	});

	/** Puts fresh recording stubs behind the bridges of the manager and captures the answers of the controller. */
	const setup = () => {
		emailBridge = new RecordingEmailBridge();
		roleBridge = new RecordingRoleBridge();
		messageBridge = new RecordingMessageBridge();
		roomBridge = new RecordingRoomBridge();
		userBridge = new RecordingUserBridge();
		livechatBridge = new RecordingLivechatBridge();
		otherBridges = Object.fromEntries(Object.entries(OTHER_RECORDERS).map(([getter, create]) => [getter, create()])) as typeof otherBridges;
		appResourceManager = new RecordingAppResourceManager();
		answers = [];

		mock.method(manager.getBridges(), 'getEmailBridge', () => emailBridge);
		mock.method(manager.getBridges(), 'getRoleBridge', () => roleBridge);
		mock.method(manager.getBridges(), 'getMessageBridge', () => messageBridge);
		mock.method(manager.getBridges(), 'getRoomBridge', () => roomBridge);
		mock.method(manager.getBridges(), 'getUserBridge', () => userBridge);
		mock.method(manager.getBridges(), 'getLivechatBridge', () => livechatBridge);
		mock.property(
			controller as unknown as { appResourceBridge: AppResourceBridge },
			'appResourceBridge',
			new AppResourceBridge(appResourceManager as never),
		);
		for (const [getter, bridge] of Object.entries(otherBridges)) {
			mock.method(manager.getBridges(), getter as keyof typeof OTHER_RECORDERS, () => bridge);
		}
		mock.method(controller['messenger'], 'send', async (answer: unknown) => {
			answers.push(structuredClone(answer));
		});
	};

	beforeEach(() => {
		// Stands for the IPC channel in both directions.
		process.send = ((message: JsonRpc, _a: unknown, _b: unknown, callback: (error: Error | null) => void) => {
			emitted.add((message as { method: string }).method);
			callback(null);

			void (async () => {
				await deliver(message);

				if (!('id' in message) || message.id === undefined) {
					return;
				}

				const response = answers.at(-1) as JsonRpc;
				// The caller gets its own copy of the answer, as it would through the IPC channel.
				const payload = isErrorObject(response) ? { error: new Error(response.error.message) } : { detail: structuredClone(response) };

				Messenger.RPCResponseObserver.emit(`response:${message.id}`, payload);
			})();

			return true;
		}) as typeof process.send;
	});

	afterEach(() => {
		process.send = originalSend;
		mock.restoreAll();
	});

	/** Grants every permission, or none; `denied` withholds the named ones from a full grant. */
	const grant = (granted: boolean, denied: unknown[] = []) => {
		mock.method(AppPermissionManager, 'notifyAboutError', () => undefined);

		return mock.method(AppPermissionManager, 'hasPermission', (_appId: string, permission: unknown) =>
			granted && !denied.includes(permission) ? permission : undefined,
		);
	};

	/** Runs one accessor call and records what the caller got, what the host answered to each request and what the stubs saw. */
	const run = async (permitted: boolean, call: (accessors: Accessors) => Promise<unknown>, denied: unknown[] = []) => {
		const host = createHostClient(Messenger.sendRequest);

		mock.restoreAll();
		setup();
		grant(permitted, denied);

		let outcome: { value: unknown } | { error: string };

		// The settings that the app resource bridge writes carry the time of the write.
		mock.timers.enable({ apis: ['Date'], now: 0 });
		// The accessors stamp the app id that the subprocess registered, which is the app id of the connection.
		AppObjectRegistry.set('id', controller['getAppId']());

		const creator = new ModifyCreator(Messenger.sendRequest);
		const updater = new ModifyUpdater(Messenger.sendRequest);

		try {
			outcome = {
				value: await call({
					role: new RoleRead(host),
					email: new EmailCreator(host),
					messageRead: new MessageRead(host),
					roomRead: new RoomRead(host),
					userRead: new UserRead(host),
					livechatRead: new LivechatRead(host),
					livechatCreator: creator.getLivechatCreator(),
					livechatUpdater: updater.getLivechatUpdater(),
					messageUpdater: new MessageUpdater(host),
					creator,
					updater,
					extender: new ModifyExtender(Messenger.sendRequest),
					deleter: new ModifyDeleter(Messenger.sendRequest),
					notifier: new Notifier(Messenger.sendRequest),
					http: new Http({} as never, {} as never, new HttpExtend(), host),
					moderation: new ModerationModify(host),
					appAccessors: new AppAccessors(Messenger.sendRequest),
					persistence: new Persistence(host),
					persistenceRead: new PersistenceRead(host),
					callHistoryRead: new CallHistoryRead(host),
					cloudWorkspaceRead: new CloudWorkspaceRead(host),
					contactRead: new ContactRead(host),
					environmentalVariableRead: new EnvironmentalVariableRead(host),
					oauthAppsModify: new OAuthAppsModify(host),
					threadRead: new ThreadRead(host),
					uiController: new UIController(host),
					uploadRead: new UploadRead(host),
					videoConferenceRead: new VideoConferenceRead(host),
					oauthAppsReader: new OAuthAppsReader(host),
					scheduler: new SchedulerModify(host),
					serverSettingRead: new ServerSettingRead(host),
					serverSettingsModify: new ServerSettingsModify(host),
					serverSettingUpdater: new ServerSettingUpdater(host),
				}),
			};
		} catch (error) {
			outcome = { error: (error as Error).message };
		} finally {
			mock.timers.reset();
			AppObjectRegistry.clear();
		}

		assert.ok(answers.length > 0, 'the host answered');

		return {
			outcome,
			responses: (answers as JsonRpc[]).map(describeAnswer),
			calls: [
				...emailBridge.calls,
				...roleBridge.calls,
				...messageBridge.calls,
				...roomBridge.calls,
				...userBridge.calls,
				...livechatBridge.calls,
				...Object.values(otherBridges).flatMap((bridge) => bridge.calls),
				...appResourceManager.calls,
			],
		};
	};

	cases.forEach((testCase) => {
		describe(testCase.name, () => {
			[true, false].forEach((permitted) => {
				it(`${permitted ? 'with' : 'without'} the permission, makes the same stub calls and answers the same on the contract and the legacy path`, async () => {
					const legacy = await run(permitted, () => testCase.viaLegacy(Messenger.sendRequest, controller['getAppId']()));

					const contract = await run(permitted, (accessors) => testCase.viaContract(accessors, controller['getAppId']()));

					assert.deepStrictEqual(contract.calls, legacy.calls);
					if (testCase.compareOutcome !== false) {
						assert.deepStrictEqual(contract.outcome, legacy.outcome);
					}
					assert.deepStrictEqual(contract.responses, legacy.responses);

					if (permitted) {
						assert.strictEqual(
							contract.calls.length + (testCase.unstubbedRequests ?? 0) - (testCase.extraStubCalls ?? 0),
							contract.responses.length,
						);

						for (const call of contract.calls) {
							const position = APP_ID_POSITION[`${call.bridge}.${call.method}`] ?? call.args.length - 1;

							if (typeof position === 'function') {
								assert.strictEqual(position(call.args), controller['getAppId'](), `${call.bridge}.${call.method}`);
							} else if (position !== 'none') {
								assert.strictEqual(call.args[position], controller['getAppId'](), `${call.bridge}.${call.method}`);
							}
						}
					} else {
						assert.deepStrictEqual(
							contract.calls.filter((call) => !isUngated(call)),
							[],
						);
					}
				});
			});
		});
	});

	it('answers -32000 on both paths when a room with ABAC attributes is created without the abac.write permission', async () => {
		const room = { ...NEW_ROOM, abacAttributes: [{ key: 'k', values: ['v'] }] } as IRoom;
		const denied = [AppPermissions.abac.write];

		const legacy = await run(true, () => legacyEmitters['room.create'](Messenger.sendRequest, { ...room }, []), denied);
		const contract = await run(
			true,
			({ creator }) => {
				const builder = creator.startRoom({ ...room });

				return creator.finish(builder);
			},
			denied,
		);

		assert.strictEqual(contract.responses.length, 1);
		assert.strictEqual((contract.responses[0] as { code: number }).code, -32000);
		assert.deepStrictEqual(contract.responses, legacy.responses);
		assert.deepStrictEqual(contract.outcome, legacy.outcome);
		assert.deepStrictEqual(contract.calls, []);
		assert.deepStrictEqual(legacy.calls, []);
	});

	it('gives user.getAppUser the app of the connection, whatever app id the caller passes', async () => {
		const own = await run(true, ({ userRead }) => userRead.getAppUser());
		const explicit = await run(true, ({ userRead }) => userRead.getAppUser('other-app'));
		const legacy = await run(true, () => legacyEmitters['user.getAppUser'](Messenger.sendRequest, 'other-app'));

		assert.deepStrictEqual(explicit.calls, own.calls);
		assert.deepStrictEqual(explicit.outcome, own.outcome);
		assert.deepStrictEqual(legacy.calls, [{ bridge: 'user', method: 'getAppUser', args: ['other-app'] }]);
	});

	it('gives a targetAppId that reads APP_ID to the host method unchanged (the contract path only: the legacy path rewrites the value)', async () => {
		const { calls } = await run(true, ({ deleter }) => deleter.deleteUsers('APP_ID', 'bot' as UserType.BOT));

		assert.deepStrictEqual(calls, [{ bridge: 'user', method: 'deleteUsersCreatedByApp', args: ['APP_ID', 'bot'] }]);
	});

	it('gives a field whose value reads APP_ID to the host method unchanged (the contract path only: the legacy path rewrites the value)', async () => {
		const { outcome, calls } = await run(true, ({ role }) => role.getOneByIdOrName('APP_ID'));

		assert.deepStrictEqual(outcome, { value: ROLE });
		assert.deepStrictEqual(calls, [{ bridge: 'role', method: 'getOneByIdOrName', args: ['APP_ID', controller['getAppId']()] }]);
	});

	it('gives http.call the app id of the connection, and answers -32602 to an info or params that carry an app id', async () => {
		const host = createHostClient(Messenger.sendRequest);
		const info = { method: 'get' as never, url: 'https://example.com', request: {} };

		const own = await run(true, () => host.request('http.call', { info }));
		const nested = await run(true, () => host.request('http.call', { info: { ...info, appId: 'other-app' } } as never));
		const top = await run(true, () => host.request('http.call', { info, appId: 'other-app' } as never));

		assert.deepStrictEqual(own.calls, [{ bridge: 'http', method: 'call', args: [{ ...info, appId: controller['getAppId']() }] }]);

		for (const rejected of [nested, top]) {
			assert.deepStrictEqual(rejected.calls, []);
			assert.strictEqual((rejected.responses[0] as { code: number }).code, -32602);
		}
	});

	it('gives the UI interaction bridge an interaction and a view that name the app of the connection, where the legacy path names another app', async () => {
		const host = createHostClient(Messenger.sendRequest);
		const appId = controller['getAppId']();
		const user = { id: 'u1' };
		const forged = { type: 'modal.open', triggerId: 'tr1', appId: 'other-app', view: { id: 'view1', appId: 'other-app', blocks: [] } };
		const closing = { type: 'modal.close', triggerId: 'tr1', appId: 'other-app', viewId: 'view1' };

		const contract = await run(true, async () => {
			await host.request('uiInteraction.notifyUser', { user, interaction: forged as never });
			await host.request('uiInteraction.notifyUser', { user, interaction: closing as never });
		});
		const legacy = await run(true, () => legacyEmitters['uiInteraction.notifyUser'](Messenger.sendRequest, user, forged));

		assert.deepStrictEqual(contract.calls, [
			{
				bridge: 'uiInteraction',
				method: 'notifyUser',
				args: [user, { ...forged, appId, view: { ...forged.view, appId } }, appId],
			},
			{ bridge: 'uiInteraction', method: 'notifyUser', args: [user, { ...closing, appId }, appId] },
		]);
		assert.deepStrictEqual(legacy.calls, [{ bridge: 'uiInteraction', method: 'notifyUser', args: [user, forged, appId] }]);
	});

	it('gives the update of an OAuth app the app id of the connection, where the legacy path names another app', async () => {
		const appId = controller['getAppId']();
		const forged = { ...OAUTH_APP, appId: 'other-app' };

		const contract = await run(true, ({ oauthAppsModify }) => oauthAppsModify.updateOAuthApp(forged, 'o1'));
		const legacy = await run(true, () => legacyEmitters['oauthApps.update'](Messenger.sendRequest, forged, 'o1'));
		const own = await run(true, ({ oauthAppsModify }) => oauthAppsModify.updateOAuthApp(OAUTH_APP, 'o1'));

		assert.deepStrictEqual(contract.calls, [{ bridge: 'oauthApps', method: 'update', args: [{ ...OAUTH_APP, appId }, 'o1', appId] }]);
		assert.deepStrictEqual(legacy.calls, [{ bridge: 'oauthApps', method: 'update', args: [forged, 'o1', appId] }]);
		assert.deepStrictEqual(own.calls, [{ bridge: 'oauthApps', method: 'update', args: [OAUTH_APP, 'o1', appId] }]);
	});

	it('gives an outbound provider the app id of the connection, where the legacy path names another app or none', async () => {
		const appId = controller['getAppId']();
		const register = (provider: object) => (accessors: Accessors) =>
			accessors.appAccessors.getConfigurationExtend().outboundCommunication.registerPhoneProvider(provider as never);
		const forged = { name: 'o2', type: 'phone', appId: 'other-app' };
		const unnamed = { name: 'o2', type: 'phone' };
		const added = (provider: object) => [
			{ bridge: 'appResource', method: 'outboundCommunicationProviderManager.addProvider', args: [appId, provider] },
		];

		const contract = await run(true, register(forged));
		const contractUnnamed = await run(true, register(unnamed));
		const legacy = await run(true, () => legacyEmitters['appResource.registerOutboundProvider'](Messenger.sendRequest, forged));
		const legacyUnnamed = await run(true, () => legacyEmitters['appResource.registerOutboundProvider'](Messenger.sendRequest, unnamed));

		assert.deepStrictEqual(contract.calls, added({ ...forged, appId }));
		assert.deepStrictEqual(contractUnnamed.calls, added({ ...unnamed, appId }));
		assert.deepStrictEqual(legacy.calls, added(forged));
		assert.deepStrictEqual(legacyUnnamed.calls, added(unnamed));
	});

	it('gives the scheduler a job id that names a processor of the app of the connection, where the legacy path names another app', async () => {
		const host = createHostClient(Messenger.sendRequest);
		const appId = controller['getAppId']();
		const own = `job_${appId}`;
		const ownJob = { id: `job_other-app_${appId}` };

		const contract = await run(true, async () => {
			await host.request('scheduler.scheduleOnce', { job: { id: 'job_other-app', when: 'in 1 minute' } });
			await host.request('scheduler.scheduleRecurring', { job: { id: 'job_other-app', interval: 60 } });
			await host.request('scheduler.cancelJob', { jobId: 'job_other-app' });
			await host.request('scheduler.cancelJob', { jobId: own });
		});
		const legacy = await run(true, async () => {
			await legacyEmitters['scheduler.scheduleOnce'](Messenger.sendRequest, { id: 'job_other-app', when: 'in 1 minute' });
			await legacyEmitters['scheduler.cancelJob'](Messenger.sendRequest, 'job_other-app');
		});

		assert.deepStrictEqual(contract.calls, [
			{ bridge: 'scheduler', method: 'scheduleOnce', args: [{ ...ownJob, when: 'in 1 minute' }, appId] },
			{ bridge: 'scheduler', method: 'scheduleRecurring', args: [{ ...ownJob, interval: 60 }, appId] },
			{ bridge: 'scheduler', method: 'cancelJob', args: [ownJob.id, appId] },
			{ bridge: 'scheduler', method: 'cancelJob', args: [own, appId] },
		]);
		assert.deepStrictEqual(legacy.calls, [
			{ bridge: 'scheduler', method: 'scheduleOnce', args: [{ id: 'job_other-app', when: 'in 1 minute' }, appId] },
			{ bridge: 'scheduler', method: 'cancelJob', args: ['job_other-app', appId] },
		]);
	});

	describe('the runtime notifications', () => {
		it('sends runtime.log from Messenger.log to the host log', async () => {
			setup();

			const log = mock.method(console, 'log', () => undefined);

			Messenger.log(['a line', 2]);
			await new Promise((resolve) => setImmediate(resolve));

			assert.deepStrictEqual(log.mock.calls[0]?.arguments, ['SUBPROCESS LOG', ['a line', 2]]);
			assert.ok(emitted.has('runtime.log'));
		});

		(['uncaughtException', 'unhandledRejection'] as const).forEach((origin) => {
			it(`sends runtime.${origin} from the listener of the node runtime with the error text`, async () => {
				let listener: ((error: unknown, origin: string) => void) | undefined;

				mock.method(process, 'on', (event: string, handler: typeof listener) => {
					if (event === 'uncaughtException') {
						listener = handler;
					}

					return process;
				});
				registerErrorListeners();
				mock.restoreAll();
				setup();

				const store = mock.method(controller['logStorage'], 'storeEntries', () => Promise.resolve({} as never));

				assert.ok(listener, 'the node runtime registered a listener');
				listener(new Error('it broke'), origin);
				await new Promise((resolve) => setImmediate(resolve));

				assert.strictEqual(store.mock.calls.length, 1);

				const entry = store.mock.calls[0].arguments[0] as { method: string; entries: { args: unknown[] }[] };

				assert.strictEqual(entry.method, `runtime:${origin}`);
				assert.match(String(entry.entries[0].args[0]), /^Error: it broke/);
				assert.ok(emitted.has(`runtime.${origin}`));
			});
		});

		it('sends runtime.ready when the main loop starts', async () => {
			setup();

			const onReady = mock.fn();
			const connected = Object.getOwnPropertyDescriptor(process, 'connected');

			controller.on('ready', onReady);
			mock.method(process, 'on', () => process);
			Object.defineProperty(process, 'connected', { value: true, configurable: true });

			try {
				startMainLoop();
				await new Promise((resolve) => setImmediate(resolve));
			} finally {
				controller.off('ready', onReady);

				if (connected) {
					Object.defineProperty(process, 'connected', connected);
				} else {
					delete (process as { connected?: boolean }).connected;
				}
			}

			assert.strictEqual(onReady.mock.callCount(), 1);
			assert.ok(emitted.has('runtime.ready'));
		});
	});

	it('emits every path of the contract, or names it on the allowlist with a reason', () => {
		const missing = contractPaths.filter((contractPath) => !emitted.has(contractPath) && !(contractPath in NO_EMITTER_ALLOWLIST));

		assert.deepStrictEqual(missing, [], 'a contract path has no emitter in this test');

		for (const [allowed, reason] of Object.entries(NO_EMITTER_ALLOWLIST)) {
			assert.ok(contractPaths.includes(allowed), `${allowed} is on the allowlist but not in the contract`);
			assert.ok(reason.length > 0);
		}
	});
});
