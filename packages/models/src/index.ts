import { getDb } from './database/database';
import {
	TeamMemberRaw,
	MessagesRaw,
	LivechatInquiryRaw,
	LivechatDepartmentAgentsRaw,
	PermissionsRaw,
	LoginServiceConfigurationRaw,
	InstanceStatusRaw,
	IntegrationHistoryRaw,
	IntegrationsRaw,
	EmailInboxRaw,
	LivechatRoomsRaw,
	LivechatPriorityRaw,
	UploadsRaw,
	LivechatVisitorsRaw,
	RolesRaw,
	RoomsRaw,
	SubscriptionsRaw,
	TeamRaw,
	TrashRaw,
	UsersRaw,
	UsersSessionsRaw,
	AbacAttributesRaw,
	ServerEventsRaw,
	SamlUsedAssertionsRaw,
	CronHistoryRaw,
	VideoConferenceRaw,
	MatrixRTCMembershipsRaw,
	MatrixRTCOpenIdTokensRaw,
} from './modelClasses';
import { registerModel } from './proxify';

export { getCollectionName } from './getCollectionName';

export * from './modelClasses';

export * from './dummy/ReadReceipts';

export * from './helpers';

export { registerModel } from './proxify';
export * from './proxies';
export { type Updater, UpdaterImpl } from './updater';
export { getConnection, openConnection } from './database/connection';
export { getDb, getMongoClient, readSecondaryPreferred } from './database/database';
export { onceTransactionCommitedSuccessfully, shouldRetryTransaction, wrapInSessionTransaction } from './database/transactions';
export { isCursorNotFoundMongoError, isDuplicateKeyMongoError, isIndexNotFoundMongoError } from './database/errors';

export function registerServiceModels(): void {
	const db = getDb();
	const trash = new TrashRaw(db);

	registerModel('IUsersSessionsModel', () => new UsersSessionsRaw(db));
	registerModel('IUsersModel', () => new UsersRaw(db));

	registerModel('IRolesModel', () => new RolesRaw(db));
	registerModel('IRoomsModel', () => new RoomsRaw(db));
	registerModel('ISubscriptionsModel', () => new SubscriptionsRaw(db, trash));
	registerModel('ITeamModel', () => new TeamRaw(db));
	registerModel('ITeamMemberModel', () => new TeamMemberRaw(db));

	registerModel('IMessagesModel', () => new MessagesRaw(db));

	registerModel('ILivechatInquiryModel', () => new LivechatInquiryRaw(db, trash));
	registerModel('ILivechatDepartmentAgentsModel', () => new LivechatDepartmentAgentsRaw(db, trash));

	registerModel('IPermissionsModel', () => new PermissionsRaw(db));
	registerModel('ILoginServiceConfigurationModel', () => new LoginServiceConfigurationRaw(db));
	registerModel('IInstanceStatusModel', () => new InstanceStatusRaw(db));
	registerModel('IIntegrationHistoryModel', () => new IntegrationHistoryRaw(db));
	registerModel('IIntegrationsModel', () => new IntegrationsRaw(db));
	registerModel('IEmailInboxModel', () => new EmailInboxRaw(db));
	registerModel('ILivechatPriorityModel', new LivechatPriorityRaw(db));
	registerModel('ILivechatRoomsModel', () => new LivechatRoomsRaw(db));
	registerModel('IUploadsModel', () => new UploadsRaw(db));
	registerModel('ILivechatVisitorsModel', () => new LivechatVisitorsRaw(db));
	registerModel('IAbacAttributesModel', () => new AbacAttributesRaw(db));
	registerModel('IServerEventsModel', () => new ServerEventsRaw(db));
	// The video-conference stream decides who may follow a call by reading it, and that check runs in whichever
	// process holds the stream — ddp-streamer, once the services are split out.
	registerModel('IVideoConferenceModel', () => new VideoConferenceRaw(db));
	registerModel('IMatrixRTCMembershipsModel', () => new MatrixRTCMembershipsRaw(db));
	registerModel('IMatrixRTCOpenIdTokensModel', () => new MatrixRTCOpenIdTokensRaw(db));
	registerModel('ISamlUsedAssertionsModel', () => new SamlUsedAssertionsRaw(db));
	registerModel('ICronHistoryModel', () => new CronHistoryRaw(db));
}
