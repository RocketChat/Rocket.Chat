import { proxify } from './lib/proxify';
import type { IAbacService } from './types/IAbacService';
import type { IAccount, ILoginResult } from './types/IAccount';
import type {
	IAISearchService,
	AISearchAnswerMessage,
	AISearchAnswerResult,
	AISearchFilters,
	AISearchModelOption,
	AISearchResult,
	AISearchStatus,
	AISearchType,
} from './types/IAISearchService';
import type { IAnalyticsService } from './types/IAnalyticsService';
import type { IApiService } from './types/IApiService';
import type { IAppsEngineService } from './types/IAppsEngineService';
import type { IAuthorization, RoomAccessValidator, UserWithRoles } from './types/IAuthorization';
import type { IAuthorizationLivechat } from './types/IAuthorizationLivechat';
import type { IBannerService } from './types/IBannerService';
import type { CalendarBatchOptions, CalendarBatchResult, ICalendarService } from './types/ICalendarService';
import type { ICallHistoryService } from './types/ICallHistoryService';
import type { IDeviceManagementService } from './types/IDeviceManagementService';
import type { IEnterpriseSettings } from './types/IEnterpriseSettings';
import type { IFederationMatrixService } from './types/IFederationMatrixService';
import type { IImportService } from './types/IImportService';
import type { ILDAPEEService } from './types/ILDAPEEService';
import type { ILDAPService } from './types/ILDAPService';
import type { ILicense } from './types/ILicense';
import type { IMediaCallService } from './types/IMediaCallService';
import type { IMediaService, ResizeResult } from './types/IMediaService';
import type { IMessageReadsService } from './types/IMessageReadsService';
import type { IMessageService } from './types/IMessageService';
import type { IMeteor, AutoUpdateRecord } from './types/IMeteor';
import type { INPSService, NPSCreatePayload, NPSVotePayload } from './types/INPSService';
import type { IOmnichannelAnalyticsService } from './types/IOmnichannelAnalyticsService';
import type { IOmnichannelEEService } from './types/IOmnichannelEEService';
import type { IOmnichannelIntegrationService } from './types/IOmnichannelIntegrationService';
import type { IOmnichannelService } from './types/IOmnichannelService';
import type { IOmnichannelTranscriptService } from './types/IOmnichannelTranscriptService';
import type { IPresence } from './types/IPresence';
import type { IPushService } from './types/IPushService';
import type { IQueueWorkerService, HealthAggResult } from './types/IQueueWorkerService';
import type { IRoomService, ICreateRoomParams, ISubscriptionExtraData } from './types/IRoomService';
import type { ISAUMonitorService } from './types/ISAUMonitorService';
import type { IScheduledMessageService, ScheduledMessageCreateParams } from './types/IScheduledMessageService';
import type { ISettingsService } from './types/ISettingsService';
import type { IStatusVisibilityService } from './types/IStatusVisibilityService';
import type {
	ITeamService,
	ITeamUpdateData,
	ITeamMemberParams,
	ITeamMemberInfo,
	ITeamInfo,
	ITeamCreateParams,
	ITeamAutocompleteResult,
	IListRoomsFilter,
} from './types/ITeamService';
import type { ITelemetryEvent, TelemetryMap, TelemetryEvents } from './types/ITelemetryEvent';
import type {
	UiKitCoreAppBlockActionPayload,
	UiKitCoreAppViewClosedPayload,
	UiKitCoreAppViewSubmitPayload,
	IUiKitCoreApp,
	IUiKitCoreAppService,
} from './types/IUiKitCoreApp';
import type {
	IInsertContactAvatarParams,
	ISendFileLivechatMessageParams,
	ISendFileMessageParams,
	IUploadFileParams,
	IUploadService,
} from './types/IUploadService';
import type { IUserService } from './types/IUserService';
import type { AnnouncedRemoteMemberships, IVideoConfService, VideoConferenceJoinOptions } from './types/IVideoConfService';
import type { IXMPPServerService } from './types/IXMPPServerService';

export type { AppStatusReport } from './types/IAppsEngineService';
export type {
	IAbacService,
	AbacActor,
	AbacCreationAttributesDenialReason,
	AbacCreationAttributesResult,
	AbacMembershipPreviewResult,
	AbacRoomAttributesGrant,
	AbacRoomMembershipPreviewPage,
	AbacUsersAllowedInRoomResult,
} from './types/IAbacService';
export type { PresenceScope } from './types/IStatusVisibilityService';
export { asyncLocalStorage } from './lib/asyncLocalStorage';
export { ClientSafeError, isClientSafeError } from './ClientSafeError';
export { api } from './api';
export type { EventSignatures, RelayedStreamEvent } from './events/Events';
export { LocalBroker } from './LocalBroker';
export type { ClusterTransport } from './LocalBroker';

export type { IBroker, IBrokerNode, BaseMetricOptions, CallingOptions, IServiceMetrics } from './types/IBroker';

export type { IServiceContext, IServiceClass } from './types/ServiceClass';
export { ServiceClass, ServiceClassInternal } from './types/ServiceClass';

export type { IFederationMatrixService } from './types/IFederationMatrixService';
export type { IXMPPServerService } from './types/IXMPPServerService';

export type {
	ConversationData,
	AgentOverviewDataOptions,
	ChartDataOptions,
	AnalyticsOverviewDataOptions,
	ChartDataResult,
	AnalyticsOverviewDataResult,
} from './types/IOmnichannelAnalyticsService';

export { getInstanceMethods } from './lib/getInstanceMethods';
export { LocalServiceRegistry, getCallableMethods } from './lib/LocalServiceRegistry';
export type { LocalHandler } from './lib/LocalServiceRegistry';
export { ServiceStarter } from './lib/ServiceStarter';

export type { ICreateRoomOptions } from './types/IRoomService';

export type {
	AutoUpdateRecord,
	IAccount,
	IAnalyticsService,
	IApiService,
	IAppsEngineService,
	IAuthorization,
	IAuthorizationLivechat,
	IBannerService,
	ICreateRoomParams,
	IDeviceManagementService,
	IEnterpriseSettings,
	ILDAPEEService,
	ILDAPService,
	ILicense,
	IListRoomsFilter,
	ILoginResult,
	IMediaService,
	IMeteor,
	INPSService,
	IOmnichannelService,
	IPresence,
	IPushService,
	IMediaCallService,
	IMessageReadsService,
	IRoomService,
	ISAUMonitorService,
	ISubscriptionExtraData,
	ITeamAutocompleteResult,
	ITeamCreateParams,
	ITeamInfo,
	ITeamMemberInfo,
	ITeamMemberParams,
	ITeamService,
	ITeamUpdateData,
	ITelemetryEvent,
	UiKitCoreAppBlockActionPayload,
	UiKitCoreAppViewClosedPayload,
	UiKitCoreAppViewSubmitPayload,
	IUiKitCoreApp,
	IUiKitCoreAppService,
	IVideoConfService,
	AnnouncedRemoteMemberships,
	NPSCreatePayload,
	NPSVotePayload,
	ResizeResult,
	RoomAccessValidator,
	UserWithRoles,
	TelemetryEvents,
	TelemetryMap,
	VideoConferenceJoinOptions,
	IInsertContactAvatarParams,
	ISendFileLivechatMessageParams,
	ISendFileMessageParams,
	IUploadFileParams,
	IUploadService,
	CalendarBatchOptions,
	CalendarBatchResult,
	ICalendarService,
	IScheduledMessageService,
	ScheduledMessageCreateParams,
	IAISearchService,
	AISearchAnswerMessage,
	AISearchAnswerResult,
	AISearchFilters,
	AISearchModelOption,
	AISearchResult,
	AISearchStatus,
	AISearchType,
	ICallHistoryService,
	IOmnichannelTranscriptService,
	IQueueWorkerService,
	HealthAggResult,
	IMessageService,
	ISettingsService,
	IStatusVisibilityService,
	IOmnichannelEEService,
	IOmnichannelIntegrationService,
	IImportService,
	IOmnichannelAnalyticsService,
	IUserService,
};
export { proxify };

// TODO think in a way to not have to pass the service name to proxify here as well
export const Authorization = proxify<IAuthorization>('authorization');
export const Apps = proxify<IAppsEngineService>('apps-engine');
export const Presence = proxify<IPresence>('presence');
export const Account = proxify<IAccount>('accounts');
export const License = proxify<ILicense>('license');
export const MeteorService = proxify<IMeteor>('meteor');
export const Banner = proxify<IBannerService>('banner');
export const UiKitCoreApp = proxify<IUiKitCoreAppService>('uikit-core-app');
export const NPS = proxify<INPSService>('nps');
export const Team = proxify<ITeamService>('team');
export const MessageReads = proxify<IMessageReadsService>('message-reads');
export const Room = proxify<IRoomService>('room');
export const Media = proxify<IMediaService>('media');
export const MediaCall = proxify<IMediaCallService>('media-call');
export const Analytics = proxify<IAnalyticsService>('analytics');
export const LDAP = proxify<ILDAPService>('ldap');
export const LDAPEnterprise = proxify<ILDAPEEService>('ldap-enterprise');
export const SAUMonitor = proxify<ISAUMonitorService>('sau-monitor');
export const DeviceManagement = proxify<IDeviceManagementService>('device-management');
export const VideoConf = proxify<IVideoConfService>('video-conference');
export const Upload = proxify<IUploadService>('upload');
export const Calendar = proxify<ICalendarService>('calendar');
export const ScheduledMessage = proxify<IScheduledMessageService>('scheduled-message');
export const CallHistory = proxify<ICallHistoryService>('call-history');
export const QueueWorker = proxify<IQueueWorkerService>('queue-worker');
export const OmnichannelTranscript = proxify<IOmnichannelTranscriptService>('omnichannel-transcript');
export const Message = proxify<IMessageService>('message');
export const Settings = proxify<ISettingsService>('settings');
export const StatusVisibility = proxify<IStatusVisibilityService>('status-visibility');
export const OmnichannelIntegration = proxify<IOmnichannelIntegrationService>('omnichannel-integration');
export const Omnichannel = proxify<IOmnichannelService>('omnichannel');
export const OmnichannelEEService = proxify<IOmnichannelEEService>('omnichannel-ee');
export const Import = proxify<IImportService>('import');
export const OmnichannelAnalytics = proxify<IOmnichannelAnalyticsService>('omnichannel-analytics');
export const User = proxify<IUserService>('user');
export const Push = proxify<IPushService>('push');

// Calls without wait. Means that the service is optional and the result may be an error
// of service/method not available
export const EnterpriseSettings = proxify<IEnterpriseSettings>('ee-settings');

export const FederationMatrix = proxify<IFederationMatrixService>('federation-matrix');
export const XMPPServer = proxify<IXMPPServerService>('xmpp-server');
export const Abac = proxify<IAbacService>('abac');
export const AISearch = proxify<IAISearchService>('ai-search');
