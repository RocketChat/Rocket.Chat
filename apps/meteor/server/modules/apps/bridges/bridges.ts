import type { IAppServerOrchestrator } from '@rocket.chat/apps';
import { AppBridges } from '@rocket.chat/apps/dist/server/bridges/AppBridges';

import { AppActivationBridge } from './activation';
import { AppApisBridge } from './api';
import { AppCallHistoryBridge } from './callHistory';
import { AppCloudBridge } from './cloud';
import { AppCommandsBridge } from './commands';
import { AppContactBridge } from './contact';
import { AppDetailChangesBridge } from './details';
import { AppEmailBridge } from './email';
import { AppEnvironmentalVariableBridge } from './environmental';
import { AppExperimentalBridge } from './experimental';
import { AppHttpBridge } from './http';
import { AppInternalBridge } from './internal';
import { AppInternalFederationBridge } from './internalFederation';
import { AppListenerBridge } from './listeners';
import { AppLivechatBridge } from './livechat';
import { AppMessageBridge } from './messages';
import { AppModerationBridge } from './moderation';
import { AppOAuthAppsBridge } from './oauthApps';
import { OutboundCommunicationBridge } from './outboundCommunication';
import { AppPersistenceBridge } from './persistence';
import { AppRoleBridge } from './roles';
import { AppRoomBridge } from './rooms';
import { AppSchedulerBridge } from './scheduler';
import { AppSettingBridge } from './settings';
import { AppThreadBridge } from './thread';
import { UiInteractionBridge } from './uiInteraction';
import { AppUploadBridge } from './uploads';
import { AppUserBridge } from './users';
import { AppVideoConferenceBridge } from './videoConferences';

export class RealAppBridges extends AppBridges {
	private readonly _actBridge;

	private readonly _cmdBridge;

	private readonly _apiBridge;

	private readonly _detBridge;

	private readonly _envBridge;

	private readonly _httpBridge;

	private readonly _lisnBridge;

	private readonly _msgBridge;

	private readonly _persistBridge;

	private readonly _roomBridge;

	private readonly _internalBridge;

	private readonly _setsBridge;

	private readonly _userBridge;

	private readonly _livechatBridge;

	private readonly _uploadBridge;

	private readonly _uiInteractionBridge;

	private readonly _schedulerBridge;

	private readonly _cloudWorkspaceBridge;

	private readonly _videoConfBridge;

	private readonly _oAuthBridge;

	private readonly _internalFedBridge;

	private readonly _moderationBridge;

	private readonly _threadBridge;

	private readonly _roleBridge;

	private readonly _emailBridge;

	private readonly _contactBridge;

	private readonly _outboundMessageBridge;

	private readonly _experimentalBridge;

	private readonly _callHistoryBridge;

	constructor(orch: IAppServerOrchestrator) {
		super();

		this._actBridge = new AppActivationBridge(orch);
		this._cmdBridge = new AppCommandsBridge(orch);
		this._apiBridge = new AppApisBridge(orch);
		this._detBridge = new AppDetailChangesBridge(orch);
		this._envBridge = new AppEnvironmentalVariableBridge(orch);
		this._httpBridge = new AppHttpBridge(orch);
		this._lisnBridge = new AppListenerBridge(orch);
		this._msgBridge = new AppMessageBridge(orch);
		this._persistBridge = new AppPersistenceBridge(orch);
		this._roomBridge = new AppRoomBridge(orch);
		this._internalBridge = new AppInternalBridge(orch);
		this._setsBridge = new AppSettingBridge(orch);
		this._userBridge = new AppUserBridge(orch);
		this._livechatBridge = new AppLivechatBridge(orch);
		this._uploadBridge = new AppUploadBridge(orch);
		this._uiInteractionBridge = new UiInteractionBridge(orch);
		this._schedulerBridge = new AppSchedulerBridge(orch);
		this._cloudWorkspaceBridge = new AppCloudBridge(orch);
		this._videoConfBridge = new AppVideoConferenceBridge(orch);
		this._oAuthBridge = new AppOAuthAppsBridge(orch);
		this._internalFedBridge = new AppInternalFederationBridge();
		this._moderationBridge = new AppModerationBridge(orch);
		this._threadBridge = new AppThreadBridge(orch);
		this._roleBridge = new AppRoleBridge(orch);
		this._emailBridge = new AppEmailBridge(orch);
		this._contactBridge = new AppContactBridge(orch);
		this._outboundMessageBridge = new OutboundCommunicationBridge(orch);
		this._experimentalBridge = new AppExperimentalBridge(orch);
		this._callHistoryBridge = new AppCallHistoryBridge(orch);
	}

	getCommandBridge() {
		return this._cmdBridge;
	}

	getApiBridge() {
		return this._apiBridge;
	}

	getEnvironmentalVariableBridge() {
		return this._envBridge;
	}

	getHttpBridge() {
		return this._httpBridge;
	}

	getListenerBridge() {
		return this._lisnBridge;
	}

	getMessageBridge() {
		return this._msgBridge;
	}

	getThreadBridge() {
		return this._threadBridge;
	}

	getPersistenceBridge() {
		return this._persistBridge;
	}

	getAppActivationBridge() {
		return this._actBridge;
	}

	getAppDetailChangesBridge() {
		return this._detBridge;
	}

	getRoomBridge() {
		return this._roomBridge;
	}

	getInternalBridge() {
		return this._internalBridge;
	}

	getServerSettingBridge() {
		return this._setsBridge;
	}

	getUserBridge() {
		return this._userBridge;
	}

	getLivechatBridge() {
		return this._livechatBridge;
	}

	getUploadBridge() {
		return this._uploadBridge;
	}

	getUiInteractionBridge() {
		return this._uiInteractionBridge;
	}

	getSchedulerBridge() {
		return this._schedulerBridge;
	}

	getCloudWorkspaceBridge() {
		return this._cloudWorkspaceBridge;
	}

	getVideoConferenceBridge() {
		return this._videoConfBridge;
	}

	getOutboundMessageBridge() {
		return this._outboundMessageBridge;
	}

	getOAuthAppsBridge() {
		return this._oAuthBridge;
	}

	getInternalFederationBridge() {
		return this._internalFedBridge;
	}

	getModerationBridge() {
		return this._moderationBridge;
	}

	getRoleBridge() {
		return this._roleBridge;
	}

	getEmailBridge() {
		return this._emailBridge;
	}

	getContactBridge() {
		return this._contactBridge;
	}

	getExperimentalBridge() {
		return this._experimentalBridge;
	}

	getCallHistoryBridge() {
		return this._callHistoryBridge;
	}
}
