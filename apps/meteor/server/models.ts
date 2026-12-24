import {
	AnalyticsRaw,
	AppsLogsModel,
	AppsModel,
	AppsPersistenceModel,
	AvatarsRaw,
	BannersDismissRaw,
	BannersRaw,
	CalendarEventRaw,
	ContactsRaw,
	ScheduledMessagesRaw,
	CallHistoryRaw,
	CredentialTokensRaw,
	CronHistoryRaw,
	CustomSoundsRaw,
	CustomUserStatusRaw,
	EmailInboxRaw,
	EmailMessageHistoryRaw,
	EmojiCustomRaw,
	ExchangeCalendarSyncStateRaw,
	ExchangeContactSyncStateRaw,
	ExchangeSyncLeaseRaw,
	ExportOperationsRaw,
	FederationKeysRaw,
	MatrixRTCMembershipsRaw,
	MatrixRTCOpenIdTokensRaw,
	ImportDataRaw,
	ImportsModel,
	InstanceStatusRaw,
	IntegrationHistoryRaw,
	IntegrationsRaw,
	InvitesRaw,
	LivechatAgentActivityRaw,
	LivechatBusinessHoursRaw,
	LivechatContactsRaw,
	LivechatCustomFieldRaw,
	LivechatDepartmentAgentsRaw,
	LivechatDepartmentRaw,
	LivechatInquiryRaw,
	LivechatPriorityRaw,
	LivechatRoomsRaw,
	LivechatTriggerRaw,
	LivechatVisitorsRaw,
	LoginServiceConfigurationRaw,
	MediaCallsRaw,
	MediaCallNegotiationsRaw,
	MessageReadsRaw,
	MessagesRaw,
	MigrationsRaw,
	ModerationReportsRaw,
	NotificationQueueRaw,
	NpsRaw,
	NpsVoteRaw,
	OAuthAccessTokensRaw,
	OAuthAppsRaw,
	OAuthAuthCodesRaw,
	LoginCodesRaw,
	UiKitViewsRaw,
	OAuthRefreshTokensRaw,
	OEmbedCacheRaw,
	PermissionsRaw,
	PushTokenRaw,
	ReadReceiptsDummy,
	registerModel,
	ReportsRaw,
	RolesRaw,
	RoomsRaw,
	ServerEventsRaw,
	SessionsRaw,
	SettingsRaw,
	SmarshHistoryRaw,
	StatisticsRaw,
	SubscriptionsRaw,
	TeamMemberRaw,
	TeamRaw,
	UploadsRaw,
	UserDataFilesRaw,
	UsersRaw,
	UsersSessionsRaw,
	VideoConferenceRaw,
	WorkspaceCredentialsRaw,
	AbacAttributesRaw,
	TwoFactorChallengesRaw,
	SamlUsedAssertionsRaw,
	getDb,
} from '@rocket.chat/models';

import { trash } from './database/trash';

const db = getDb();

registerModel('IAnalyticsModel', new AnalyticsRaw(db));
registerModel('IAppLogsModel', new AppsLogsModel(db));
registerModel('IAppsModel', new AppsModel(db));
registerModel('IAppsPersistenceModel', new AppsPersistenceModel(db));
registerModel('IAvatarsModel', new AvatarsRaw(db));
registerModel('IBannersDismissModel', new BannersDismissRaw(db));
registerModel('IBannersModel', new BannersRaw(db));
registerModel('ICalendarEventModel', new CalendarEventRaw(db));
registerModel('IScheduledMessagesModel', new ScheduledMessagesRaw(db));
registerModel('ICallHistoryModel', new CallHistoryRaw(db));
registerModel('IContactsModel', new ContactsRaw(db));
registerModel('ICredentialTokensModel', new CredentialTokensRaw(db));
registerModel('ICronHistoryModel', new CronHistoryRaw(db));
registerModel('ICustomSoundsModel', new CustomSoundsRaw(db));
registerModel('ICustomUserStatusModel', new CustomUserStatusRaw(db));
registerModel('IEmailInboxModel', new EmailInboxRaw(db));
registerModel('IEmailMessageHistoryModel', new EmailMessageHistoryRaw(db));
registerModel('IEmojiCustomModel', new EmojiCustomRaw(db, trash));
registerModel('IExchangeCalendarSyncStateModel', new ExchangeCalendarSyncStateRaw(db));
registerModel('IExchangeContactSyncStateModel', new ExchangeContactSyncStateRaw(db));
registerModel('IExchangeSyncLeaseModel', new ExchangeSyncLeaseRaw(db));
registerModel('IExportOperationsModel', new ExportOperationsRaw(db));
registerModel('IFederationKeysModel', new FederationKeysRaw(db));
registerModel('IMatrixRTCMembershipsModel', new MatrixRTCMembershipsRaw(db));
registerModel('IMatrixRTCOpenIdTokensModel', new MatrixRTCOpenIdTokensRaw(db));
registerModel('IImportDataModel', new ImportDataRaw(db));
registerModel('IImportsModel', new ImportsModel(db));
registerModel('IInstanceStatusModel', new InstanceStatusRaw(db));
registerModel('IIntegrationHistoryModel', new IntegrationHistoryRaw(db));
registerModel('IIntegrationsModel', new IntegrationsRaw(db));
registerModel('IInvitesModel', new InvitesRaw(db));
registerModel('ILivechatAgentActivityModel', new LivechatAgentActivityRaw(db));
registerModel('ILivechatBusinessHoursModel', new LivechatBusinessHoursRaw(db));
registerModel('ILivechatContactsModel', new LivechatContactsRaw(db));
registerModel('ILivechatCustomFieldModel', new LivechatCustomFieldRaw(db));
registerModel('ILivechatDepartmentAgentsModel', new LivechatDepartmentAgentsRaw(db, trash));
registerModel('ILivechatDepartmentModel', new LivechatDepartmentRaw(db, trash));
registerModel('ILivechatInquiryModel', new LivechatInquiryRaw(db, trash));
registerModel('ILivechatRoomsModel', new LivechatRoomsRaw(db, trash));
registerModel('ILivechatPriorityModel', new LivechatPriorityRaw(db));
registerModel('ILivechatTriggerModel', new LivechatTriggerRaw(db));
registerModel('ILivechatVisitorsModel', new LivechatVisitorsRaw(db));
registerModel('ILoginServiceConfigurationModel', new LoginServiceConfigurationRaw(db));
registerModel('IMediaCallsModel', new MediaCallsRaw(db));
registerModel('IMediaCallNegotiationsModel', new MediaCallNegotiationsRaw(db));
registerModel('IMessageReadsModel', new MessageReadsRaw(db));
registerModel('IMessagesModel', new MessagesRaw(db, trash));
registerModel('IMigrationsModel', new MigrationsRaw(db));
registerModel('IModerationReportsModel', new ModerationReportsRaw(db));
registerModel('INotificationQueueModel', new NotificationQueueRaw(db));
registerModel('INpsModel', new NpsRaw(db));
registerModel('INpsVoteModel', new NpsVoteRaw(db));
registerModel('IOAuthAccessTokensModel', new OAuthAccessTokensRaw(db));
registerModel('IOAuthAppsModel', new OAuthAppsRaw(db));
registerModel('IOAuthAuthCodesModel', new OAuthAuthCodesRaw(db));
registerModel('ILoginCodesModel', new LoginCodesRaw(db));
registerModel('IUiKitViewsModel', new UiKitViewsRaw(db));
registerModel('IOAuthRefreshTokensModel', new OAuthRefreshTokensRaw(db));
registerModel('IOEmbedCacheModel', new OEmbedCacheRaw(db));
registerModel('IPermissionsModel', new PermissionsRaw(db, trash));
registerModel('IPushTokenModel', new PushTokenRaw(db));
registerModel('IReadReceiptsModel', new ReadReceiptsDummy(), false);
registerModel('IReportsModel', new ReportsRaw(db));
registerModel('IRolesModel', new RolesRaw(db, trash));
registerModel('IRoomsModel', new RoomsRaw(db, trash));
registerModel('IServerEventsModel', new ServerEventsRaw(db));
registerModel('ISessionsModel', new SessionsRaw(db));
registerModel('ISettingsModel', new SettingsRaw(db, trash));
registerModel('ISmarshHistoryModel', new SmarshHistoryRaw(db));
registerModel('IStatisticsModel', new StatisticsRaw(db));
registerModel('ISubscriptionsModel', new SubscriptionsRaw(db, trash));
registerModel('ITeamMemberModel', new TeamMemberRaw(db));
registerModel('ITeamModel', new TeamRaw(db));
registerModel('IUploadsModel', new UploadsRaw(db));
registerModel('IUserDataFilesModel', new UserDataFilesRaw(db));
registerModel('IUsersModel', new UsersRaw(db, trash));
registerModel('IUsersSessionsModel', new UsersSessionsRaw(db));
registerModel('IVideoConferenceModel', new VideoConferenceRaw(db));
registerModel('IWorkspaceCredentialsModel', new WorkspaceCredentialsRaw(db));
registerModel('IAbacAttributesModel', new AbacAttributesRaw(db));
registerModel('ITwoFactorChallengesModel', new TwoFactorChallengesRaw(db));
registerModel('ISamlUsedAssertionsModel', new SamlUsedAssertionsRaw(db));
