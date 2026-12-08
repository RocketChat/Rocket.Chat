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

registerModel('IAnalyticsModel', new AnalyticsRaw(getDb()));
registerModel('IAppLogsModel', new AppsLogsModel(getDb()));
registerModel('IAppsModel', new AppsModel(getDb()));
registerModel('IAppsPersistenceModel', new AppsPersistenceModel(getDb()));
registerModel('IAvatarsModel', new AvatarsRaw(getDb()));
registerModel('IBannersDismissModel', new BannersDismissRaw(getDb()));
registerModel('IBannersModel', new BannersRaw(getDb()));
registerModel('ICalendarEventModel', new CalendarEventRaw(getDb()));
registerModel('ICallHistoryModel', new CallHistoryRaw(getDb()));
registerModel('IContactsModel', new ContactsRaw(getDb()));
registerModel('ICredentialTokensModel', new CredentialTokensRaw(getDb()));
registerModel('ICronHistoryModel', new CronHistoryRaw(getDb()));
registerModel('ICustomSoundsModel', new CustomSoundsRaw(getDb()));
registerModel('ICustomUserStatusModel', new CustomUserStatusRaw(getDb()));
registerModel('IEmailInboxModel', new EmailInboxRaw(getDb()));
registerModel('IEmailMessageHistoryModel', new EmailMessageHistoryRaw(getDb()));
registerModel('IEmojiCustomModel', new EmojiCustomRaw(getDb(), trash));
registerModel('IExchangeCalendarSyncStateModel', new ExchangeCalendarSyncStateRaw(getDb()));
registerModel('IExchangeContactSyncStateModel', new ExchangeContactSyncStateRaw(getDb()));
registerModel('IExchangeSyncLeaseModel', new ExchangeSyncLeaseRaw(getDb()));
registerModel('IExportOperationsModel', new ExportOperationsRaw(getDb()));
registerModel('IFederationKeysModel', new FederationKeysRaw(getDb()));
registerModel('IImportDataModel', new ImportDataRaw(getDb()));
registerModel('IImportsModel', new ImportsModel(getDb()));
registerModel('IInstanceStatusModel', new InstanceStatusRaw(getDb()));
registerModel('IIntegrationHistoryModel', new IntegrationHistoryRaw(getDb()));
registerModel('IIntegrationsModel', new IntegrationsRaw(getDb()));
registerModel('IInvitesModel', new InvitesRaw(getDb()));
registerModel('ILivechatAgentActivityModel', new LivechatAgentActivityRaw(getDb()));
registerModel('ILivechatBusinessHoursModel', new LivechatBusinessHoursRaw(getDb()));
registerModel('ILivechatContactsModel', new LivechatContactsRaw(getDb()));
registerModel('ILivechatCustomFieldModel', new LivechatCustomFieldRaw(getDb()));
registerModel('ILivechatDepartmentAgentsModel', new LivechatDepartmentAgentsRaw(getDb(), trash));
registerModel('ILivechatDepartmentModel', new LivechatDepartmentRaw(getDb(), trash));
registerModel('ILivechatInquiryModel', new LivechatInquiryRaw(getDb(), trash));
registerModel('ILivechatRoomsModel', new LivechatRoomsRaw(getDb(), trash));
registerModel('ILivechatPriorityModel', new LivechatPriorityRaw(getDb()));
registerModel('ILivechatTriggerModel', new LivechatTriggerRaw(getDb()));
registerModel('ILivechatVisitorsModel', new LivechatVisitorsRaw(getDb()));
registerModel('ILoginServiceConfigurationModel', new LoginServiceConfigurationRaw(getDb()));
registerModel('IMediaCallsModel', new MediaCallsRaw(getDb()));
registerModel('IMediaCallNegotiationsModel', new MediaCallNegotiationsRaw(getDb()));
registerModel('IMessageReadsModel', new MessageReadsRaw(getDb()));
registerModel('IMessagesModel', new MessagesRaw(getDb(), trash));
registerModel('IMigrationsModel', new MigrationsRaw(getDb()));
registerModel('IModerationReportsModel', new ModerationReportsRaw(getDb()));
registerModel('INotificationQueueModel', new NotificationQueueRaw(getDb()));
registerModel('INpsModel', new NpsRaw(getDb()));
registerModel('INpsVoteModel', new NpsVoteRaw(getDb()));
registerModel('IOAuthAccessTokensModel', new OAuthAccessTokensRaw(getDb()));
registerModel('IOAuthAppsModel', new OAuthAppsRaw(getDb()));
registerModel('IOAuthAuthCodesModel', new OAuthAuthCodesRaw(getDb()));
registerModel('ILoginCodesModel', new LoginCodesRaw(getDb()));
registerModel('IUiKitViewsModel', new UiKitViewsRaw(getDb()));
registerModel('IOAuthRefreshTokensModel', new OAuthRefreshTokensRaw(getDb()));
registerModel('IOEmbedCacheModel', new OEmbedCacheRaw(getDb()));
registerModel('IPermissionsModel', new PermissionsRaw(getDb(), trash));
registerModel('IPushTokenModel', new PushTokenRaw(getDb()));
registerModel('IReadReceiptsModel', new ReadReceiptsDummy(), false);
registerModel('IReportsModel', new ReportsRaw(getDb()));
registerModel('IRolesModel', new RolesRaw(getDb(), trash));
registerModel('IRoomsModel', new RoomsRaw(getDb(), trash));
registerModel('IServerEventsModel', new ServerEventsRaw(getDb()));
registerModel('ISessionsModel', new SessionsRaw(getDb()));
registerModel('ISettingsModel', new SettingsRaw(getDb(), trash));
registerModel('ISmarshHistoryModel', new SmarshHistoryRaw(getDb()));
registerModel('IStatisticsModel', new StatisticsRaw(getDb()));
registerModel('ISubscriptionsModel', new SubscriptionsRaw(getDb(), trash));
registerModel('ITeamMemberModel', new TeamMemberRaw(getDb()));
registerModel('ITeamModel', new TeamRaw(getDb()));
registerModel('IUploadsModel', new UploadsRaw(getDb()));
registerModel('IUserDataFilesModel', new UserDataFilesRaw(getDb()));
registerModel('IUsersModel', new UsersRaw(getDb(), trash));
registerModel('IUsersSessionsModel', new UsersSessionsRaw(getDb()));
registerModel('IVideoConferenceModel', new VideoConferenceRaw(getDb()));
registerModel('IWorkspaceCredentialsModel', new WorkspaceCredentialsRaw(getDb()));
registerModel('IAbacAttributesModel', new AbacAttributesRaw(getDb()));
registerModel('ITwoFactorChallengesModel', new TwoFactorChallengesRaw(getDb()));
registerModel('ISamlUsedAssertionsModel', new SamlUsedAssertionsRaw(getDb()));
