import { AppStatus, AppStatusUtils } from '@rocket.chat/apps-engine/definition/AppStatus';
import type { IAppInfo } from '@rocket.chat/apps-engine/definition/metadata';
import type { IPermission } from '@rocket.chat/apps-engine/definition/permissions/IPermission';
import type { AppManager } from '@rocket.chat/apps/dist/server/AppManager';
import type { IMarketplaceInfo } from '@rocket.chat/apps/dist/server/marketplace/IMarketplaceInfo';
import type { AppStatusReport } from '@rocket.chat/core-services';
import type { IMessage, IUser } from '@rocket.chat/core-typings';
import { License } from '@rocket.chat/license';
import { Logger } from '@rocket.chat/logger';
import { Settings, Users } from '@rocket.chat/models';
import {
	ajv,
	ajvQuery,
	BadRequestErrorResponseSchema,
	validateBadRequestErrorResponse,
	validateInternalErrorResponse,
	validateNotFoundErrorResponse,
	validateSuccessResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import type { OperationParams } from '@rocket.chat/rest-typings';
import { serverFetch as fetch } from '@rocket.chat/server-fetch';
import * as z from 'zod';

import { CloudOfflineLicenseError } from '../../../../lib/errors/CloudOfflineLicenseError';
import { Info } from '../../../../rocketchat.info';
import { API } from '../../../../server/api';
import type { APIClass } from '../../../../server/api/ApiClass';
import { documentedParameters } from '../../../../server/api/lib/documentedParameters';
import { getUploadFormData } from '../../../../server/api/lib/getUploadFormData';
import { loggerMiddleware } from '../../../../server/api/v1/middlewares/logger';
import { metricsMiddleware } from '../../../../server/api/v1/middlewares/metrics';
import { tracerSpanMiddleware } from '../../../../server/api/v1/middlewares/tracer';
import { getWorkspaceAccessToken, getWorkspaceAccessTokenWithScope } from '../../../../server/lib/cloud';
import { i18n } from '../../../../server/lib/i18n';
import { metrics } from '../../../../server/lib/metrics';
import { sendMessagesToAdmins } from '../../../../server/lib/sendMessagesToAdmins';
import { AppsEngineNoNodesFoundError } from '../../../../server/services/apps-engine/service';
import { settings } from '../../../../server/settings';
import { fetchAppsStatusFromCluster } from '../../../lib/misc/fetchAppsStatusFromCluster';
import { formatAppInstanceForRest } from '../../../lib/misc/formatAppInstanceForRest';
import { notifyMarketplace } from '../../lib/apps/marketplace/appInstall';
import { fetchMarketplaceApps } from '../../lib/apps/marketplace/fetchMarketplaceApps';
import { fetchMarketplaceCategories } from '../../lib/apps/marketplace/fetchMarketplaceCategories';
import {
	MarketplaceAppsError,
	MarketplaceConnectionError,
	MarketplaceUnsupportedVersionError,
} from '../../lib/apps/marketplace/marketplaceErrors';
import type { AppServerOrchestrator } from '../../lib/apps/orchestrator';
import { Apps } from '../../lib/apps/orchestrator';
import { canEnableApp } from '../../lib/license/canEnableApp';
import { registerActionButtonsHandler } from './endpoints/actionButtonsHandler';
import { registerAppGeneralLogsHandler } from './endpoints/appGeneralLogsHandler';
import { registerAppLogsDistinctInstanceHandler } from './endpoints/appLogsDistinctInstanceHandler';
import { registerAppLogsExportHandler } from './endpoints/appLogsExportHandler';
import { registerAppLogsHandler } from './endpoints/appLogsHandler';
import { registerAppsCountHandler } from './endpoints/appsCountHandler';

const rocketChatVersion = Info.version;
const appsEngineVersionForMarketplace = Info.marketplaceApiVersion.replace(/-.*/g, '');
const getDefaultHeaders = (): Record<string, any> => ({
	'X-Apps-Engine-Version': appsEngineVersionForMarketplace,
});

const appInfoSchema = {
	type: 'object',
	properties: {
		id: { type: 'string' },
		name: { type: 'string' },
		nameSlug: { type: 'string' },
		version: { type: 'string' },
		description: { type: 'string' },
		requiredApiVersion: { type: 'string' },
		author: {
			type: 'object',
			properties: { name: { type: 'string' }, homepage: { type: 'string' }, support: { type: 'string' } },
		},
		classFile: { type: 'string' },
		iconFile: { type: 'string' },
		implements: { type: 'array', items: { type: 'string' } },
		status: { type: 'string', enum: Object.values(AppStatus) },
	},
	required: ['id', 'requiredApiVersion', 'classFile'],
	additionalProperties: true,
};

const languageContentSchema = {
	type: 'object',
	additionalProperties: { type: 'object', additionalProperties: { type: 'string' } },
};

const appSettingSchema = {
	type: 'object',
	properties: {
		id: { type: 'string' },
		type: { type: 'string' },
		required: { type: 'boolean' },
		public: { type: 'boolean' },
		i18nLabel: { type: 'string' },
	},
	required: ['id', 'type', 'required', 'public', 'i18nLabel'],
	additionalProperties: true,
};

const urlResponse = ajv.compile<{ url: string }>({
	type: 'object',
	properties: { url: { type: 'string' }, success: { type: 'boolean', enum: [true] } },
	required: ['url', 'success'],
	additionalProperties: false,
});

const marketplaceListResponse = ajv.compile<unknown[]>({ type: 'array', items: { type: 'object', additionalProperties: true } });

const marketplaceObjectResponse = ajv.compile<Record<string, unknown>>({ type: 'object', additionalProperties: true });

const installedAppsResponse = ajv.compile<{ apps: unknown[] }>({
	type: 'object',
	properties: { apps: { type: 'array', items: appInfoSchema }, success: { type: 'boolean', enum: [true] } },
	required: ['apps', 'success'],
	additionalProperties: false,
});

const appListResponse = ajv.compile<{ apps: unknown[] }>({
	type: 'object',
	properties: {
		apps: { type: 'array', items: { type: 'object', additionalProperties: true } },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['apps', 'success'],
	additionalProperties: false,
});

const appDetailsResponse = ajv.compile<{ app?: unknown }>({
	type: 'object',
	properties: { app: { type: ['object', 'array'] }, success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

const requiredAppResponse = ajv.compile<{ app: unknown }>({
	type: 'object',
	properties: { app: { type: 'object', additionalProperties: true }, success: { type: 'boolean', enum: [true] } },
	required: ['app', 'success'],
	additionalProperties: false,
});

const appPackageResponse = ajv.compile<{ app: unknown; implemented: unknown; licenseValidation: unknown }>({
	type: 'object',
	properties: {
		app: appInfoSchema,
		implemented: { type: 'object', additionalProperties: { type: 'boolean' } },
		licenseValidation: { type: 'object', additionalProperties: true },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['app', 'implemented', 'licenseValidation', 'success'],
	additionalProperties: false,
});

const appPackageFailureResponse = ajv.compile<{
	success: false;
	error?: unknown;
	message?: string;
	status?: string;
	messages?: unknown[];
	payload?: Record<string, unknown>;
}>({
	type: 'object',
	properties: {
		...BadRequestErrorResponseSchema.properties,
		message: { type: 'string' },
		status: { type: 'string' },
		messages: { type: 'array', items: {} },
		payload: { type: 'object', additionalProperties: true },
	},
	required: ['success'],
	additionalProperties: false,
});

const uninstallResponse = ajv.compile<{ app: unknown }>({
	type: 'object',
	properties: { app: appInfoSchema, success: { type: 'boolean', enum: [true] } },
	required: ['app', 'success'],
	additionalProperties: false,
});

const uninstallFailureResponse = ajv.compile<{ success: false; app?: unknown; error?: string }>({
	type: 'object',
	properties: { ...BadRequestErrorResponseSchema.properties, app: appInfoSchema },
	required: ['success'],
	additionalProperties: false,
});

const externalComponentsResponse = ajv.compile<{ externalComponents: unknown[] }>({
	type: 'object',
	properties: {
		externalComponents: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					appId: { type: 'string' },
					name: { type: 'string' },
					description: { type: 'string' },
					icon: { type: 'string' },
					location: { type: 'string' },
					url: { type: 'string' },
				},
				required: ['appId', 'name', 'description', 'icon', 'location', 'url'],
				additionalProperties: true,
			},
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['externalComponents', 'success'],
	additionalProperties: false,
});

const externalComponentEventResponse = ajv.compile<{ result?: unknown }>({
	type: 'object',
	properties: { result: {}, success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

const languagesResponse = ajv.compile<{ apps: { id: string; languages?: unknown }[] }>({
	type: 'object',
	properties: {
		apps: {
			type: 'array',
			items: {
				type: 'object',
				properties: { id: { type: 'string' }, languages: languageContentSchema },
				required: ['id'],
				additionalProperties: false,
			},
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['apps', 'success'],
	additionalProperties: false,
});

const iconResponse = ajv.compile<Buffer>({ description: 'The image bytes of the app icon, sent with its own content type' });

const screenshotsResponse = ajv.compile<{ screenshots: unknown }>({
	type: 'object',
	properties: { screenshots: {}, success: { type: 'boolean', enum: [true] } },
	required: ['screenshots', 'success'],
	additionalProperties: false,
});

const appLanguagesResponse = ajv.compile<{ languages: unknown }>({
	type: 'object',
	properties: { languages: languageContentSchema, success: { type: 'boolean', enum: [true] } },
	required: ['languages', 'success'],
	additionalProperties: false,
});

const settingsResponse = ajv.compile<{ settings: unknown }>({
	type: 'object',
	properties: { settings: { type: 'object', additionalProperties: appSettingSchema }, success: { type: 'boolean', enum: [true] } },
	required: ['settings', 'success'],
	additionalProperties: false,
});

const settingsUpdatedResponse = ajv.compile<{ updated: unknown[] }>({
	type: 'object',
	properties: {
		updated: {
			type: 'array',
			items: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'], additionalProperties: true },
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['updated', 'success'],
	additionalProperties: false,
});

const settingResponse = ajv.compile<{ setting: unknown }>({
	type: 'object',
	properties: { setting: appSettingSchema, success: { type: 'boolean', enum: [true] } },
	required: ['setting', 'success'],
	additionalProperties: false,
});

const apisResponse = ajv.compile<{ apis: unknown[] }>({
	type: 'object',
	properties: {
		apis: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					path: { type: 'string' },
					computedPath: { type: 'string' },
					methods: { type: 'array', items: { type: 'string' } },
					examples: { type: 'object', additionalProperties: true },
				},
				required: ['path', 'computedPath', 'methods'],
				additionalProperties: false,
			},
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['apis', 'success'],
	additionalProperties: false,
});

const statusResponse = ajv.compile<{ status: string; clusterStatus?: unknown[] }>({
	type: 'object',
	properties: {
		status: { type: 'string', enum: Object.values(AppStatus) },
		clusterStatus: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					instanceId: { type: 'string' },
					isLocal: { type: 'boolean' },
					status: { type: 'string', enum: Object.values(AppStatus) },
				},
				required: ['instanceId', 'isLocal', 'status'],
				additionalProperties: false,
			},
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['status', 'success'],
	additionalProperties: false,
});

const statusChangeResponse = ajv.compile<{ status: unknown }>({
	type: 'object',
	properties: { status: {}, success: { type: 'boolean', enum: [true] } },
	required: ['status', 'success'],
	additionalProperties: false,
});

export class AppsRestApi {
	public api: APIClass<'/apps'>;

	public _orch: AppServerOrchestrator;

	public _manager: AppManager;

	constructor(orch: AppServerOrchestrator, manager: AppManager) {
		this._orch = orch;
		this._manager = manager;
		void this.loadAPI();
	}

	async loadAPI() {
		this.api = new API.ApiClass({
			apiPath: '',
			useDefaultAuth: true,
			prettyJson: false,
			enableCors: false,
			version: 'apps',
		});

		const logger = new Logger('APPS');

		this.api.router
			.use(
				metricsMiddleware({
					basePathRegex: new RegExp(/^\/api\/apps\//),
					api: this.api,
					settings,
					endpointTimeSummary: metrics.rocketchatRestApi,
					endpointTimeHistogram: metrics.rocketchatRestApiSeconds,
					responseSizeHistogram: metrics.rocketchatRestApiResponseSizeBytes,
					activeRequestsGauge: metrics.rocketchatRestApiActiveRequests,
				}),
			)
			.use(tracerSpanMiddleware)
			.use(loggerMiddleware(logger));

		this.addManagementRoutes();
		// Using the same instance of the existing API for now, to be able to use the same api prefix(/api)
		API.api.use(this.api.router);
	}

	addManagementRoutes() {
		const orchestrator = this._orch;
		const manager = this._manager;

		const handleError = (message: string, err: any) => {
			// Offline (air-gapped) licenses suppress marketplace requests at the source;
			// report the real reason instead of a generic connectivity failure.
			if (err instanceof CloudOfflineLicenseError) {
				orchestrator.getRocketChatLogger().info({ msg: err.message });
				return API.v1.failure({ error: err.message });
			}

			// when there is no `response` field in the error, it means the request
			// couldn't even make it to the server
			if (!Object.hasOwn(err, 'response')) {
				orchestrator.getRocketChatLogger().warn({ msg: message, err });
				return API.v1.internalError('Could not reach the Marketplace');
			}

			orchestrator.getRocketChatLogger().error({ msg: message, err });

			if (err.response.statusCode >= 500 && err.response.statusCode <= 599) {
				return API.v1.internalError();
			}

			if (err.response.statusCode === 404) {
				return API.v1.notFound();
			}

			return API.v1.failure();
		};

		registerActionButtonsHandler(this);
		registerAppsCountHandler(this);

		registerAppLogsDistinctInstanceHandler(this);
		registerAppLogsHandler(this);
		registerAppLogsExportHandler(this);
		registerAppGeneralLogsHandler(this);

		this.api.get(
			'incompatibleModal',
			{
				summary: 'Get Incompatible App Modal URL',
				tags: ['Apps'],
				authRequired: true,
				query: ajvQuery.compile<Partial<OperationParams<'GET', '/apps/incompatibleModal'>>>({
					type: 'object',
					properties: {
						action: {
							type: 'string',
							description: 'Action the incompatibility notice is for; used as the last segment of the returned URL.',
						},
						appId: { type: 'string', description: 'ID of the incompatible app.' },
						appVersion: { type: 'string', description: 'Version of the incompatible app.' },
					},
					additionalProperties: true,
				}),
				response: {
					200: urlResponse,
					400: validateBadRequestErrorResponse,
					401: validateUnauthorizedErrorResponse,
				},
			},
			async function action() {
				const baseUrl = orchestrator.getMarketplaceClient().getMarketplaceUrl();
				const workspaceId = settings.get<string>('Cloud_Workspace_Id');
				const { action, appId, appVersion } = this.queryParams;

				return API.v1.success({
					url: `${baseUrl}/apps/${appId}/incompatible/${appVersion}/${action}?workspaceId=${workspaceId}&rocketChatVersion=${rocketChatVersion}`,
				});
			},
		);

		this.api.get(
			'marketplace',
			{
				summary: 'List Marketplace Apps',
				tags: ['Apps'],
				authRequired: true,
				query: ajvQuery.compile<Partial<OperationParams<'GET', '/apps/marketplace'>>>({
					type: 'object',
					properties: {
						isAdminUser: {
							type: 'string',
							description: 'Set to `false` to list the Marketplace apps as an end user instead of an administrator.',
						},
					},
					additionalProperties: true,
				}),
				response: {
					200: marketplaceListResponse,
					400: validateBadRequestErrorResponse,
					401: validateUnauthorizedErrorResponse,
					404: validateNotFoundErrorResponse,
					500: validateInternalErrorResponse,
				},
			},
			async function action() {
				try {
					const apps = await fetchMarketplaceApps({ ...(this.queryParams.isAdminUser === 'false' && { endUserID: this.user._id }) });
					return API.v1.success(apps);
				} catch (err) {
					if (err instanceof MarketplaceConnectionError || err instanceof CloudOfflineLicenseError) {
						return handleError('Unable to access Marketplace. Does the server has access to the internet?', err);
					}

					if (err instanceof MarketplaceAppsError || err instanceof MarketplaceUnsupportedVersionError) {
						return API.v1.failure({ error: err.message });
					}

					if (err instanceof z.ZodError) {
						orchestrator.getRocketChatLogger().error({ msg: 'Error validating the response from Marketplace:', err });
						return API.v1.failure({ error: i18n.t('Marketplace_Failed_To_Fetch_Apps') });
					}

					return API.v1.internalError();
				}
			},
		);

		this.api.get(
			'categories',
			{
				summary: 'List Marketplace Categories',
				tags: ['Apps'],
				authRequired: true,
				response: {
					200: marketplaceListResponse,
					400: validateBadRequestErrorResponse,
					401: validateUnauthorizedErrorResponse,
					404: validateNotFoundErrorResponse,
					500: validateInternalErrorResponse,
				},
			},
			async function action() {
				try {
					const categories = await fetchMarketplaceCategories();
					return API.v1.success(categories);
				} catch (err) {
					orchestrator.getRocketChatLogger().error({ msg: 'Error fetching categories from Marketplace:', err });
					if (err instanceof MarketplaceConnectionError || err instanceof CloudOfflineLicenseError) {
						return handleError('Unable to access Marketplace. Does the server has access to the internet?', err);
					}

					if (err instanceof MarketplaceAppsError || err instanceof MarketplaceUnsupportedVersionError) {
						return API.v1.failure({ error: err.message });
					}

					if (err instanceof z.ZodError) {
						orchestrator.getRocketChatLogger().error({ msg: 'Error validating the response from Marketplace:', err });
						return API.v1.failure({ error: i18n.t('Marketplace_Failed_To_Fetch_Categories') });
					}

					return API.v1.internalError();
				}
			},
		);

		this.api.get(
			'buildExternalUrl',
			{
				summary: 'Build Marketplace URL',
				tags: ['Apps'],
				authRequired: true,
				query: ajvQuery.compile<Partial<OperationParams<'GET', '/apps/buildExternalUrl'>>>({
					type: 'object',
					properties: {
						purchaseType: {
							type: 'string',
							enum: ['buy', 'subscription'],
							description: 'Kind of purchase, either `buy` or `subscription`.',
						},
						appId: { type: 'string', description: 'ID of the app to buy or subscribe to.' },
						details: {
							type: 'string',
							description:
								'Set to `true` to link to the subscription details page instead of the plain subscription page; ignored when `purchaseType` is `buy`.',
						},
					},
					required: ['purchaseType'],
					additionalProperties: true,
				}),
				response: {
					200: urlResponse,
					400: validateBadRequestErrorResponse,
					401: validateUnauthorizedErrorResponse,
				},
			},
			async function action() {
				const baseUrl = orchestrator.getMarketplaceClient().getMarketplaceUrl();

				const workspaceId = settings.get<string>('Cloud_Workspace_Id');

				const response = await getWorkspaceAccessTokenWithScope({ scope: 'marketplace:purchase' });
				if (!response.token) {
					return API.v1.failure({ error: 'Unauthorized' });
				}

				const subscribeRoute = this.queryParams.details === 'true' ? 'subscribe/details' : 'subscribe';

				const seats = await Users.getActiveLocalUserCount();

				return API.v1.success({
					url: `${baseUrl}/apps/${this.queryParams.appId}/${
						this.queryParams.purchaseType === 'buy' ? this.queryParams.purchaseType : subscribeRoute
					}?workspaceId=${workspaceId}&token=${response.token}&seats=${seats}`,
				});
			},
		);

		this.api.get(
			'installed',
			{
				summary: 'List Installed Apps',
				tags: ['Apps'],
				authRequired: true,
				query: ajvQuery.compile<Partial<OperationParams<'GET', '/apps/installed'>>>({
					type: 'object',
					properties: {
						includeClusterStatus: {
							type: 'string',
							description: 'Set to `true` to include the status of each app on every server instance of the cluster.',
						},
					},
					additionalProperties: true,
				}),
				response: {
					200: installedAppsResponse,
					400: validateBadRequestErrorResponse,
					401: validateUnauthorizedErrorResponse,
				},
			},
			async function action() {
				const apps = await manager.get();
				let clusterStatus: AppStatusReport | undefined;

				if (this.queryParams.includeClusterStatus === 'true') {
					try {
						clusterStatus = await fetchAppsStatusFromCluster();
					} catch (error) {
						if (!(error instanceof AppsEngineNoNodesFoundError)) {						
						orchestrator
							.getRocketChatLogger()
							.debug('Request to /apps/installed with includeClusterStatus=true, but no cluster nodes found');
					}	else{
						orchestrator
							.getRocketChatLogger()
							.warn({ msg: 'Failed to fetch apps status from cluster, returning apps without it', err: error });							
					}
				}

				const formatted = await Promise.all(apps.map((app) => formatAppInstanceForRest(app, clusterStatus)));

				return API.v1.success({ apps: formatted });
			},
		);

		// WE NEED TO MOVE EACH ENDPOINT HANDLER TO IT'S OWN FILE
		this.api.post(
			'',
			{
				summary: 'Install an App',
				tags: ['Apps'],
				authRequired: true,
				permissionsRequired: ['manage-apps'],
				applyMeteorContext: true,
				body: ajv.compile<Partial<OperationParams<'POST', '/apps'>>>({
					type: 'object',
					properties: {
						url: { type: 'string' },
						appId: { type: 'string' },
						marketplace: { type: 'boolean' },
						version: { type: 'string' },
						permissionsGranted: {
							type: 'array',
							items: {
								type: 'object',
								properties: { name: { type: 'string' }, required: { type: 'boolean' } },
								required: ['name'],
								additionalProperties: true,
							},
						},
					},
					additionalProperties: true,
				}),
				response: {
					200: appPackageResponse,
					400: appPackageFailureResponse,
					401: validateUnauthorizedErrorResponse,
					500: validateInternalErrorResponse,
				},
			},
			async function action() {
				let buff;
				let marketplaceInfo: IMarketplaceInfo[] | undefined;
				let permissionsGranted;

				if (this.bodyParams.url) {
					try {
						// SECURITY: user needs specific privileges to send this. Bypassing the SSRF check is okay for now.
						const response = await fetch(this.bodyParams.url, {
							ignoreSsrfValidation: true,
						});

						if (response.status !== 200 || response.headers.get('content-type') !== 'application/zip') {
							return API.v1.failure({
								error: 'Invalid url. It doesn\'t exist or is not "application/zip".',
							});
						}

						buff = await response.buffer();
					} catch (err: any) {
						orchestrator.getRocketChatLogger().error({ msg: 'Error fetching App from URL:', err });
						return API.v1.internalError();
					}
				} else if ('appId' in this.bodyParams && this.bodyParams.appId && this.bodyParams.marketplace && this.bodyParams.version) {
					const headers = getDefaultHeaders();
					try {
						const downloadToken = await getWorkspaceAccessToken(true, 'marketplace:download', false);
						const marketplaceToken = await getWorkspaceAccessToken();

						const [downloadResponse, marketplaceResponse] = await Promise.all([
							Apps.getMarketplaceClient()
								.fetch(`v2/apps/${this.bodyParams.appId}/download/${this.bodyParams.version}?token=${downloadToken}`, {
									headers,
									// SECURITY: user needs specific privileges to send this. Bypassing the SSRF check is okay for now.
									ignoreSsrfValidation: true,
								})
								.catch((cause) => {
									throw new Error('App package download failed', { cause });
								}),
							Apps.getMarketplaceClient()
								.fetch(`v1/apps/${this.bodyParams.appId}?appVersion=${this.bodyParams.version}`, {
									headers: {
										Authorization: `Bearer ${marketplaceToken}`,
										...headers,
									},
									// SECURITY: user needs specific privileges to send this. Bypassing the SSRF check is okay for now.
									ignoreSsrfValidation: true,
								})
								.catch((cause) => {
									throw new Error('App metadata download failed', { cause });
								}),
						]);

						if (downloadResponse.headers.get('content-type') !== 'application/zip') {
							throw new Error('Invalid url. It doesn\'t exist or is not "application/zip".');
						}

						buff = Buffer.from(await downloadResponse.arrayBuffer());
						marketplaceInfo = await marketplaceResponse.json();

						// Note: marketplace responds with an array of the marketplace info on the app, but it is expected
						// to always have one element since we are fetching a specific app version.
						if (!Array.isArray(marketplaceInfo) || marketplaceInfo?.length !== 1) {
							orchestrator.getRocketChatLogger().error({ msg: 'Error getting app information from marketplace', marketplaceInfo });
							throw new Error('Invalid response from the Marketplace');
						}

						permissionsGranted = this.bodyParams.permissionsGranted;
					} catch (err: unknown) {
						let message;

						if (err instanceof Error) {
							orchestrator.getRocketChatLogger().error({ msg: 'Error installing app from marketplace:', err });
							message = err.message;
						} else {
							message = err;
						}

						return API.v1.failure({ error: message });
					}
				} else {
					const app = await getUploadFormData(
						{
							request: this.request,
						},
						{ field: 'app', sizeLimit: settings.get('FileUpload_MaxFileSize') },
					);

					const { fields: formData } = app;

					buff = app.fileBuffer;
					permissionsGranted = (() => {
						try {
							const permissions: IPermission[] = JSON.parse(formData?.permissions || '');
							return permissions.length ? permissions : undefined;
						} catch {
							return undefined;
						}
					})();
				}

				if (!buff) {
					return API.v1.failure({ error: 'app_file_error', message: 'Failed to get a file to install for the App. ' });
				}

				// Used mostly in Cloud hosting for security reasons
				if (!marketplaceInfo && orchestrator.shouldDisablePrivateAppInstallation()) {
					return API.v1.internalError('private_app_install_disabled');
				}

				const user = orchestrator?.getConverters()?.get('users')?.convertToApp(this.user);

				const aff = await manager.add(buff, {
					...(marketplaceInfo && { marketplaceInfo }),
					permissionsGranted,
					enable: false,
					user,
				});
				const info: IAppInfo & { status?: AppStatus } = aff.getAppInfo();

				if (aff.hasStorageError()) {
					return API.v1.failure({ error: 'app_storage_error', status: 'storage_error', messages: [aff.getStorageError()] });
				}

				if (aff.hasAppUserError()) {
					return API.v1.failure({
						error: 'app_user_error',
						status: 'app_user_error',
						messages: [(aff.getAppUserError() as Record<string, any>).message],
						payload: { username: (aff.getAppUserError() as Record<string, any>).username },
					});
				}

				info.status = await aff.getApp().getStatus();

				void notifyMarketplace('install', info);

				try {
					await canEnableApp(aff.getApp().getStorageItem());

					const success = await manager.changeStatus(info.id, AppStatus.MANUALLY_ENABLED);
					info.status = await success.getStatus();
				} catch (error) {
					orchestrator.getRocketChatLogger().warn({
						msg: 'App was installed but could not be enabled',
						appId: info.id,
						err: error,
					});
				}

				void orchestrator.getNotifier().appAdded(info.id);

				return API.v1.success({
					app: info,
					implemented: aff.getImplementedInferfaces(),
					licenseValidation: aff.getLicenseValidationResult(),
				});
			},
		);

		this.api.get(
			'buildExternalAppRequest',
			{
				summary: 'Build App Request URL',
				tags: ['Apps'],
				authRequired: true,
				query: ajvQuery.compile<Partial<OperationParams<'GET', '/apps/buildExternalAppRequest'>>>({
					type: 'object',
					properties: { appId: { type: 'string', minLength: 1, description: 'ID of the app the access request URL is built for.' } },
					required: ['appId'],
					additionalProperties: true,
				}),
				response: {
					200: urlResponse,
					400: validateBadRequestErrorResponse,
					401: validateUnauthorizedErrorResponse,
				},
			},
			async function action() {
				const baseUrl = orchestrator.getMarketplaceClient().getMarketplaceUrl();
				const workspaceId = settings.get<string>('Cloud_Workspace_Id');

				const requester = {
					id: this.user._id,
					username: this.user.username,
					name: this.user.name,
					nickname: this.user.nickname,
					emails: this.user?.emails?.map((e) => e.address),
				};

				let admins: {
					id: string;
					username?: string;
					name?: string;
					nickname?: string;
				}[] = [];
				try {
					const adminsRaw = await Users.findUsersInRoles(['admin'], undefined, {
						projection: {
							_id: 1,
							username: 1,
							name: 1,
							nickname: 1,
						},
					}).toArray();

					admins = adminsRaw.map((a) => {
						return {
							id: a._id,
							username: a.username,
							name: a.name,
							nickname: a.nickname,
						};
					});
				} catch (err) {
					orchestrator.getRocketChatLogger().error({ msg: 'Error fetching admins for app request', err });
				}

				const queryParams = new URLSearchParams();
				queryParams.set('workspaceId', workspaceId);
				queryParams.set('frameworkVersion', appsEngineVersionForMarketplace);
				queryParams.set('requester', Buffer.from(JSON.stringify(requester)).toString('base64'));
				queryParams.set('admins', Buffer.from(JSON.stringify(admins)).toString('base64'));

				return API.v1.success({
					url: `${baseUrl}/apps/${this.queryParams.appId}/requestAccess?${queryParams.toString()}`,
				});
			},
		);

		this.api.get(
			'externalComponents',
			{
				summary: 'List External Components',
				tags: ['Apps'],
				authRequired: false,
				response: {
					200: externalComponentsResponse,
					400: validateBadRequestErrorResponse,
				},
			},
			function action() {
				const externalComponents = orchestrator.getProvidedComponents();

				return API.v1.success({ externalComponents });
			},
		);

		this.api.get(
			'languages',
			{
				summary: 'Get Languages of All Apps',
				tags: ['Apps'],
				authRequired: false,
				response: {
					200: languagesResponse,
					400: validateBadRequestErrorResponse,
				},
			},
			async function action() {
				const apps = (await manager.get()).map((prl) => ({
					id: prl.getID(),
					languages: prl.getStorageItem().languageContent,
				}));

				return API.v1.success({ apps });
			},
		);

		this.api.post(
			'externalComponentEvent',
			{
				summary: 'Send an External Component Event',
				tags: ['Apps'],
				authRequired: true,
				body: ajv.compile<OperationParams<'POST', '/apps/externalComponentEvent'>>({
					type: 'object',
					properties: {
						externalComponent: { type: 'string', minLength: 1 },
						event: { type: 'string', enum: ['IPostExternalComponentOpened', 'IPostExternalComponentClosed'] },
					},
					required: ['externalComponent', 'event'],
					additionalProperties: true,
				}),
				response: {
					200: externalComponentEventResponse,
					400: validateBadRequestErrorResponse,
					401: validateUnauthorizedErrorResponse,
					500: validateInternalErrorResponse,
				},
			},
			function action() {
				try {
					const { event, externalComponent } = this.bodyParams;
					// oxlint-disable-next-line typescript/no-unsafe-call -- externalComponentEvent is not declared on IListenerBridge
					const result = (Apps.getBridges()?.getListenerBridge() as Record<string, any>).externalComponentEvent(event, externalComponent);

					return API.v1.success({ result });
				} catch (e: any) {
					orchestrator.getRocketChatLogger().error({
						msg: "Error triggering external components' events",
						err: e,
					});
					return API.v1.internalError();
				}
			},
		);

		this.api.get(
			'bundles/:id/apps',
			{
				summary: 'List Apps in a Bundle',
				tags: ['Apps'],
				params: documentedParameters({ id: z.string().describe('ID of the Marketplace bundle whose apps are listed.') }),
				authRequired: true,
				permissionsRequired: ['manage-apps'],
				response: {
					200: appListResponse,
					400: validateBadRequestErrorResponse,
					401: validateUnauthorizedErrorResponse,
					500: validateInternalErrorResponse,
				},
			},
			async function action() {
				const headers: Record<string, any> = {};
				const token = await getWorkspaceAccessToken();
				if (token) {
					headers.Authorization = `Bearer ${token}`;
				}

				let result;
				try {
					const request = await orchestrator
						.getMarketplaceClient()
						// SECURITY: user needs specific privileges to send this. Bypassing the SSRF check is okay for now.
						.fetch(`v1/bundles/${this.urlParams.id}/apps`, {
							headers,
							ignoreSsrfValidation: true,
						});
					if (request.status !== 200) {
						orchestrator.getRocketChatLogger().error({
							msg: "Error getting the Bundle's Apps from the Marketplace",
							response: await request.json(),
						});
						return API.v1.failure();
					}
					result = await request.json();
				} catch (err: any) {
					orchestrator.getRocketChatLogger().error({ msg: "Error getting the Bundle's Apps from the Marketplace:", err });
					return API.v1.internalError();
				}

				return API.v1.success({ apps: result });
			},
		);

		this.api.get(
			'featured-apps',
			{
				summary: 'List Featured Apps',
				tags: ['Apps'],
				authRequired: true,
				response: {
					200: marketplaceObjectResponse,
					400: validateBadRequestErrorResponse,
					401: validateUnauthorizedErrorResponse,
					404: validateNotFoundErrorResponse,
					500: validateInternalErrorResponse,
				},
			},
			async function action() {
				const headers = getDefaultHeaders();
				const token = await getWorkspaceAccessToken();
				if (token) {
					headers.Authorization = `Bearer ${token}`;
				}

				let result;
				try {
					// SECURITY: user needs specific privileges to send this. Bypassing the SSRF check is okay for now.
					const request = await orchestrator.getMarketplaceClient().fetch(`v1/featured-apps`, {
						headers,
						ignoreSsrfValidation: true,
					});
					if (request.status !== 200) {
						orchestrator
							.getRocketChatLogger()
							.error({ msg: 'Error getting the Featured Apps from the Marketplace:', response: await request.json() });
						return API.v1.failure();
					}
					result = await request.json();
				} catch (e) {
					return handleError('Unable to access Marketplace. Does the server has access to the internet?', e);
				}

				return API.v1.success(result);
			},
		);

		this.api.get(
			'app-request',
			{
				summary: 'List App Requests',
				tags: ['Apps'],
				authRequired: true,
				query: ajvQuery.compile<Partial<OperationParams<'GET', '/apps/app-request'>>>({
					type: 'object',
					properties: {
						appId: { type: 'string', description: 'Only lists requests made for this app.' },
						q: { type: 'string', description: 'Search text forwarded to the Marketplace to filter the requests.' },
						sort: { type: 'string', description: 'Sort expression forwarded to the Marketplace to order the requests.' },
						limit: { type: 'string', description: 'Maximum number of requests to return; defaults to 25.' },
						offset: { type: 'string', description: 'Number of requests to skip; defaults to 0.' },
					},
					additionalProperties: true,
				}),
				response: {
					200: marketplaceObjectResponse,
					400: validateBadRequestErrorResponse,
					401: validateUnauthorizedErrorResponse,
				},
			},
			async function action() {
				const { appId, q = '', sort = '', limit = 25, offset = 0 } = this.queryParams;
				const headers = getDefaultHeaders();

				const token = await getWorkspaceAccessToken();
				if (token) {
					headers.Authorization = `Bearer ${token}`;
				}

				try {
					const request = await orchestrator
						.getMarketplaceClient()
						.fetch(`v1/app-request?appId=${appId}&q=${q}&sort=${sort}&limit=${limit}&offset=${offset}`, {
							headers,
							// SECURITY: user needs specific privileges to send this. Bypassing the SSRF check is okay for now.
							ignoreSsrfValidation: true,
						});
					const result = await request.json();

					if (!request.ok) {
						throw new Error(result.error);
					}
					return API.v1.success(result);
				} catch (err: any) {
					orchestrator.getRocketChatLogger().error({ msg: 'Error getting the app requests from marketplace', err });

					return API.v1.failure(err.message);
				}
			},
		);

		this.api.get(
			'app-request/stats',
			{
				summary: 'Get App Request Stats',
				tags: ['Apps'],
				authRequired: true,
				response: {
					200: marketplaceObjectResponse,
					400: validateBadRequestErrorResponse,
					401: validateUnauthorizedErrorResponse,
				},
			},
			async function action() {
				const headers = getDefaultHeaders();

				const token = await getWorkspaceAccessToken();
				if (token) {
					headers.Authorization = `Bearer ${token}`;
				}

				try {
					const request = await orchestrator
						.getMarketplaceClient()
						// SECURITY: user needs specific privileges to send this. Bypassing the SSRF check is okay for now.
						.fetch(`v1/app-request/stats`, {
							headers,
							ignoreSsrfValidation: true,
						});
					const result = await request.json();
					if (!request.ok) {
						throw new Error(result.error);
					}
					return API.v1.success(result);
				} catch (err: any) {
					orchestrator.getRocketChatLogger().error({ msg: 'Error getting app request stats from marketplace', err });

					return API.v1.failure(err.message);
				}
			},
		);

		this.api.post(
			'app-request/markAsSeen',
			{
				summary: 'Mark App Requests as Seen',
				tags: ['Apps'],
				authRequired: true,
				body: ajv.compile<Partial<OperationParams<'POST', '/apps/app-request/markAsSeen'>>>({
					type: 'object',
					properties: { unseenRequests: { type: 'array', items: { type: 'string' } } },
					additionalProperties: true,
				}),
				response: {
					200: marketplaceObjectResponse,
					400: validateBadRequestErrorResponse,
					401: validateUnauthorizedErrorResponse,
				},
			},
			async function action() {
				const headers = getDefaultHeaders();

				const token = await getWorkspaceAccessToken();
				if (token) {
					headers.Authorization = `Bearer ${token}`;
				}

				const { unseenRequests } = this.bodyParams;

				try {
					const request = await orchestrator.getMarketplaceClient().fetch(`v1/app-request/markAsSeen`, {
						method: 'POST',
						headers,
						body: { ids: unseenRequests },
						// SECURITY: user needs specific privileges to send this. Bypassing the SSRF check is okay for now.
						ignoreSsrfValidation: true,
					});
					const result = await request.json();

					if (!request.ok) {
						throw new Error(result.error);
					}

					return API.v1.success(result);
				} catch (err: any) {
					orchestrator.getRocketChatLogger().error({ msg: 'Error marking app requests as seen in marketplace', err });

					return API.v1.failure(err.message);
				}
			},
		);

		this.api.post(
			'notify-admins',
			{
				summary: 'Notify Admins About an App Request',
				tags: ['Apps'],
				authRequired: true,
				body: ajv.compile<Partial<OperationParams<'POST', '/apps/notify-admins'>>>({
					type: 'object',
					properties: {
						appId: { type: 'string' },
						appName: { type: 'string' },
						appVersion: { type: 'string' },
						message: { type: 'string' },
					},
					additionalProperties: true,
				}),
				response: {
					200: validateSuccessResponse,
					400: validateBadRequestErrorResponse,
					401: validateUnauthorizedErrorResponse,
				},
			},
			async function action() {
				const { appId, appName, appVersion, message } = this.bodyParams;
				const workspaceUrl = settings.get<string>('Site_Url');

				const regex = new RegExp('\\/$', 'gm');
				const safeWorkspaceUrl = workspaceUrl.replace(regex, '');
				const learnMore = `${safeWorkspaceUrl}/marketplace/explore/info/${appId}/${appVersion}/requests`;

				try {
					const msgs: (params: { adminUser: IUser }) => Promise<Partial<IMessage>> = async ({ adminUser }) => {
						return {
							msg: i18n.t('App_Request_Admin_Message', {
								admin_name: adminUser.name || '',
								app_name: appName || '',
								user_name: `@${this.user.username}`,
								message: message || '',
								learn_more: learnMore,
								interpolation: { escapeValue: false },
							}),
						};
					};

					await sendMessagesToAdmins({ msgs });

					return API.v1.success();
				} catch (err) {
					orchestrator.getRocketChatLogger().error({ msg: 'Error notifying admins about app request', err });
					return API.v1.failure();
				}
			},
		);

		this.api.get(
			':id',
			{
				summary: 'Get App Info',
				tags: ['Apps'],
				params: documentedParameters({ id: z.string().describe('ID of the app.') }),
				authRequired: true,
				permissionsRequired: ['manage-apps'],
				applyMeteorContext: true,
				query: ajvQuery.compile<{ marketplace?: string; version?: string; appVersion?: string; update?: string }>({
					type: 'object',
					properties: {
						marketplace: {
							type: 'string',
							description:
								'When set together with `version`, or with `update` and `appVersion`, the app is fetched from the Marketplace instead of the installed apps.',
						},
						version: { type: 'string', description: 'Marketplace version of the app to fetch; only used together with `marketplace`.' },
						appVersion: {
							type: 'string',
							description:
								'Version string sent to the Marketplace as `appVersion` when looking up the latest release; only used together with `marketplace` and `update`.',
						},
						update: {
							type: 'string',
							description: 'When set together with `marketplace` and `appVersion`, returns the latest Marketplace release of the app.',
						},
					},
					additionalProperties: true,
				}),
				response: {
					200: appDetailsResponse,
					400: validateBadRequestErrorResponse,
					401: validateUnauthorizedErrorResponse,
					404: validateNotFoundErrorResponse,
					500: validateInternalErrorResponse,
				},
			},
			async function action() {
				if (this.queryParams.marketplace && this.queryParams.version) {
					const headers: Record<string, any> = {}; // DO NOT ATTACH THE FRAMEWORK/ENGINE VERSION HERE.
					const token = await getWorkspaceAccessToken();
					if (token) {
						headers.Authorization = `Bearer ${token}`;
					}

					let result: any;
					try {
						const request = await orchestrator
							.getMarketplaceClient()
							// SECURITY: user needs specific privileges to send this. Bypassing the SSRF check is okay for now.
							.fetch(`v1/apps/${this.urlParams.id}?appVersion=${this.queryParams.version}`, {
								headers,
								ignoreSsrfValidation: true,
							});
						if (request.status !== 200) {
							orchestrator
								.getRocketChatLogger()
								.error({ msg: 'Error getting the App from the Marketplace:', response: await request.json() });
							return API.v1.failure();
						}
						result = await request.json();
					} catch (e) {
						return handleError('Unable to access Marketplace. Does the server has access to the internet?', e);
					}

					return API.v1.success({ app: result[0] });
				}

				if (this.queryParams.marketplace && this.queryParams.update && this.queryParams.appVersion) {
					const headers = getDefaultHeaders();
					const token = await getWorkspaceAccessToken();
					if (token) {
						headers.Authorization = `Bearer ${token}`;
					}

					let result;
					try {
						const request = await orchestrator
							.getMarketplaceClient()
							.fetch(`v1/apps/${this.urlParams.id}/latest?appVersion=${this.queryParams.appVersion}`, {
								headers,
								// SECURITY: user needs specific privileges to send this. Bypassing the SSRF check is okay for now.
								ignoreSsrfValidation: true,
							});
						if (request.status !== 200) {
							orchestrator
								.getRocketChatLogger()
								.error({ msg: 'Error getting the App update from the Marketplace:', response: await request.json() });
							return API.v1.failure();
						}
						result = await request.json();
					} catch (e) {
						return handleError('Unable to access Marketplace. Does the server has access to the internet?', e);
					}

					return API.v1.success({ app: result });
				}
				const app = manager.getOneById(this.urlParams.id);
				if (!app) {
					return API.v1.notFound(`No App found by the id of: ${this.urlParams.id}`);
				}

				return API.v1.success({
					app: await formatAppInstanceForRest(app),
				});
			},
		);

		this.api.post(
			':id',
			{
				summary: 'Update an App',
				tags: ['Apps'],
				params: documentedParameters({ id: z.string().describe('ID of the installed app to update.') }),
				authRequired: true,
				permissionsRequired: ['manage-apps'],
				applyMeteorContext: true,
				body: ajv.compile<Partial<OperationParams<'POST', '/apps/:id'>>>({
					type: 'object',
					properties: {
						url: { type: 'string' },
						appId: { type: 'string' },
						marketplace: { type: 'boolean' },
						version: { type: 'string' },
						permissionsGranted: {
							type: 'array',
							items: {
								type: 'object',
								properties: { name: { type: 'string' }, required: { type: 'boolean' } },
								required: ['name'],
								additionalProperties: true,
							},
						},
					},
					additionalProperties: true,
				}),
				response: {
					200: appPackageResponse,
					400: appPackageFailureResponse,
					401: validateUnauthorizedErrorResponse,
					500: validateInternalErrorResponse,
				},
			},
			async function action() {
				let buff;
				let permissionsGranted;
				let isPrivateAppUpload = false;

				if (this.bodyParams.url) {
					// SECURITY: user needs specific privileges to send this. Bypassing the SSRF check is okay for now.
					const response = await fetch(this.bodyParams.url, {
						ignoreSsrfValidation: true,
					});

					if (response.status !== 200 || response.headers.get('content-type') !== 'application/zip') {
						return API.v1.failure({
							error: 'Invalid url. It doesn\'t exist or is not "application/zip".',
						});
					}

					buff = Buffer.from(await response.arrayBuffer());
				} else if (this.bodyParams.appId && this.bodyParams.marketplace && this.bodyParams.version) {
					const headers = getDefaultHeaders();
					const token = await getWorkspaceAccessToken(true, 'marketplace:download', false);

					try {
						const response = await orchestrator
							.getMarketplaceClient()
							.fetch(`v2/apps/${this.bodyParams.appId}/download/${this.bodyParams.version}?token=${token}`, {
								headers,
								// SECURITY: user needs specific privileges to send this. Bypassing the SSRF check is okay for now.
								ignoreSsrfValidation: true,
							});

						if (response.status !== 200) {
							orchestrator
								.getRocketChatLogger()
								.error({ msg: 'Error getting the App from the Marketplace:', response: await response.json() });
							return API.v1.failure();
						}

						if (response.headers.get('content-type') !== 'application/zip') {
							return API.v1.failure({
								error: 'Invalid url. It doesn\'t exist or is not "application/zip".',
							});
						}

						buff = Buffer.from(await response.arrayBuffer());
					} catch (err: any) {
						orchestrator.getRocketChatLogger().error({ msg: 'Error getting the App from the Marketplace:', err });
						return API.v1.internalError();
					}

					permissionsGranted = this.bodyParams.permissionsGranted;
				} else {
					isPrivateAppUpload = true;

					const app = await getUploadFormData(
						{
							request: this.request,
						},
						{ field: 'app', sizeLimit: settings.get('FileUpload_MaxFileSize') },
					);

					const { fields: formData } = app;

					buff = app.fileBuffer;
					permissionsGranted = (() => {
						try {
							const permissions: IPermission[] = JSON.parse(formData?.permissions || '');
							return permissions.length ? permissions : undefined;
						} catch {
							return undefined;
						}
					})();
				}

				if (!buff) {
					return API.v1.failure({ error: 'Failed to get a file to install for the App. ' });
				}

				if (isPrivateAppUpload && orchestrator.shouldDisablePrivateAppInstallation()) {
					return API.v1.internalError('private_app_install_disabled');
				}

				const isCommunityWorkspace = !License.hasValidLicense();

				// Note: exempt apps happen when a private app was uploaded to a community workspace before
				//       the private app restriction was enforced. We still allow the users to use their
				//       exempt apps, but they can't update them, since they could just upload a new version
				//       containing a totally different app under the same id :(
				const isExemptApp = isPrivateAppUpload && isCommunityWorkspace;
				if (isExemptApp) {
					return API.v1.failure({ error: 'Cannot_Update_Exempt_App' });
				}

				const user = orchestrator?.getConverters()?.get('users')?.convertToApp(this.user);

				const aff = await manager.update(buff, permissionsGranted, { user, loadApp: true });
				const info: IAppInfo & { status?: AppStatus } = aff.getAppInfo();

				if (aff.hasStorageError()) {
					return API.v1.failure({ status: 'storage_error', messages: [aff.getStorageError()] });
				}

				if (aff.hasAppUserError()) {
					return API.v1.failure({
						status: 'app_user_error',
						messages: [(aff.getAppUserError() as Record<string, any>).message],
						payload: { username: (aff.getAppUserError() as Record<string, any>).username },
					});
				}

				info.status = await aff.getApp().getStatus();

				void notifyMarketplace('update', info);

				void orchestrator.getNotifier().appUpdated(info.id);

				return API.v1.success({
					app: info,
					implemented: aff.getImplementedInferfaces(),
					licenseValidation: aff.getLicenseValidationResult(),
				});
			},
		);

		this.api.delete(
			':id',
			{
				summary: 'Uninstall an App',
				tags: ['Apps'],
				params: documentedParameters({ id: z.string().describe('ID of the app to uninstall.') }),
				authRequired: true,
				permissionsRequired: ['manage-apps'],
				applyMeteorContext: true,
				response: {
					200: uninstallResponse,
					400: uninstallFailureResponse,
					401: validateUnauthorizedErrorResponse,
					404: validateNotFoundErrorResponse,
				},
			},
			async function action() {
				const prl = manager.getOneById(this.urlParams.id);

				if (!prl) {
					return API.v1.notFound(`No App found by the id of: ${this.urlParams.id}`);
				}

				const user = orchestrator?.getConverters()?.get('users').convertToApp(this.user);

				const info: IAppInfo & { status?: AppStatus } = prl.getInfo();
				try {
					await manager.remove(prl.getID(), { user });
					info.status = AppStatus.DISABLED;
				} catch (e) {
					info.status = await prl.getStatus();
					return API.v1.failure({ app: info });
				}

				void notifyMarketplace('uninstall', info);

				return API.v1.success({ app: info });
			},
		);

		this.api.get(
			':id/versions',
			{
				summary: 'Get App Versions',
				tags: ['Apps'],
				params: documentedParameters({ id: z.string().describe('ID of the app whose Marketplace versions are listed.') }),
				authRequired: true,
				response: {
					200: appListResponse,
					400: validateBadRequestErrorResponse,
					401: validateUnauthorizedErrorResponse,
					404: validateNotFoundErrorResponse,
					500: validateInternalErrorResponse,
				},
			},
			async function action() {
				const headers: Record<string, any> = {}; // DO NOT ATTACH THE FRAMEWORK/ENGINE VERSION HERE.
				const token = await getWorkspaceAccessToken();
				if (token) {
					headers.Authorization = `Bearer ${token}`;
				}

				let result;
				let statusCode;
				try {
					const request = await orchestrator
						.getMarketplaceClient()
						// SECURITY: user needs specific privileges to send this. Bypassing the SSRF check is okay for now.
						.fetch(`v1/apps/${this.urlParams.id}`, {
							headers,
							ignoreSsrfValidation: true,
						});
					statusCode = request.status;
					result = await request.json();

					if (!request.ok) {
						throw new Error(result.error);
					}
				} catch (e) {
					return handleError('Unable to access Marketplace. Does the server has access to the internet?', e);
				}

				if (!result || statusCode !== 200) {
					orchestrator.getRocketChatLogger().error({ msg: 'Error getting the App versions from the Marketplace:', result });
					return API.v1.failure();
				}

				return API.v1.success({ apps: result });
			},
		);

		this.api.post(
			':id/sync',
			{
				summary: 'Sync an App with the Marketplace',
				tags: ['Apps'],
				params: documentedParameters({ id: z.string().describe('ID of the app to sync with the Marketplace.') }),
				authRequired: true,
				permissionsRequired: ['manage-apps'],
				response: {
					200: requiredAppResponse,
					400: validateBadRequestErrorResponse,
					401: validateUnauthorizedErrorResponse,
					500: validateInternalErrorResponse,
				},
			},
			async function action() {
				const headers = getDefaultHeaders();
				const token = await getWorkspaceAccessToken();
				if (token) {
					headers.Authorization = `Bearer ${token}`;
				}

				const workspaceId = await Settings.getValueById<string>('Cloud_Workspace_Id');
				if (!workspaceId) {
					return API.v1.failure('No workspace id found');
				}

				let result;
				let statusCode;
				try {
					const request = await orchestrator
						.getMarketplaceClient()
						// SECURITY: user needs specific privileges to send this. Bypassing the SSRF check is okay for now.
						.fetch(`v1/workspaces/${workspaceId}/apps/${this.urlParams.id}`, {
							headers,
							ignoreSsrfValidation: true,
						});

					statusCode = request.status;
					result = await request.json();

					if (!request.ok) {
						throw new Error(result.error);
					}
				} catch (err: any) {
					orchestrator.getRocketChatLogger().error({ msg: 'Error syncing the App from the Marketplace:', err });
					return API.v1.internalError();
				}

				if (statusCode !== 200) {
					orchestrator.getRocketChatLogger().error({ msg: 'Error getting the App from the Marketplace during sync:', result });
					return API.v1.failure();
				}

				await Apps.updateAppsMarketplaceInfo([result]);

				return API.v1.success({ app: result });
			},
		);

		this.api.get(
			':id/icon',
			{
				summary: 'Get App Icon',
				tags: ['Apps'],
				params: documentedParameters({ id: z.string().describe('ID of the installed app whose icon is returned.') }),
				authRequired: false,
				response: {
					200: iconResponse,
					400: validateBadRequestErrorResponse,
					404: validateNotFoundErrorResponse,
				},
				responseContentType: { 200: 'image/*' },
			},
			function action() {
				const prl = manager.getOneById(this.urlParams.id);
				if (!prl) {
					return API.v1.notFound(`No App found by the id of: ${this.urlParams.id}`);
				}

				const info = prl.getInfo();
				if (!info?.iconFileContent) {
					return API.v1.notFound(`No App found by the id of: ${this.urlParams.id}`);
				}

				const imageData = info.iconFileContent.split(';base64,');

				const buf = Buffer.from(imageData[1], 'base64');

				return {
					statusCode: 200,
					headers: {
						'Content-Length': String(buf.length),
						'Content-Type': imageData[0].replace('data:', ''),
					},
					body: buf,
				};
			},
		);

		this.api.get(
			':id/screenshots',
			{
				summary: 'Get App Screenshots',
				tags: ['Apps'],
				params: documentedParameters({ id: z.string().describe('ID of the app whose Marketplace screenshots are returned.') }),
				authRequired: false,
				response: {
					200: screenshotsResponse,
					400: validateBadRequestErrorResponse,
				},
			},
			async function action() {
				const appId = this.urlParams.id;
				const headers = getDefaultHeaders();

				try {
					const request = await orchestrator
						.getMarketplaceClient()
						// SECURITY: user needs specific privileges to send this. Bypassing the SSRF check is okay for now.
						.fetch(`v1/apps/${appId}/screenshots`, {
							headers,
							ignoreSsrfValidation: true,
						});
					const data = await request.json();

					return API.v1.success({
						screenshots: data,
					});
				} catch (err: any) {
					orchestrator.getRocketChatLogger().error({ msg: 'Error getting the App screenshots from the Marketplace:', err });
					return API.v1.failure(err.message);
				}
			},
		);

		this.api.get(
			':id/languages',
			{
				summary: 'Get App Languages',
				tags: ['Apps'],
				params: documentedParameters({ id: z.string().describe('ID of the installed app whose translations are returned.') }),
				authRequired: false,
				response: {
					200: appLanguagesResponse,
					400: validateBadRequestErrorResponse,
					404: validateNotFoundErrorResponse,
				},
			},
			function action() {
				const prl = manager.getOneById(this.urlParams.id);

				if (prl) {
					const languages = prl.getStorageItem().languageContent || {};

					return API.v1.success({ languages });
				}
				return API.v1.notFound(`No App found by the id of: ${this.urlParams.id}`);
			},
		);

		this.api.get(
			':id/settings',
			{
				summary: 'Get App Settings',
				tags: ['Apps'],
				params: documentedParameters({ id: z.string().describe('ID of the installed app whose settings are returned.') }),
				authRequired: true,
				permissionsRequired: ['manage-apps'],
				response: {
					200: settingsResponse,
					400: validateBadRequestErrorResponse,
					401: validateUnauthorizedErrorResponse,
					404: validateNotFoundErrorResponse,
				},
			},
			function action() {
				const prl = manager.getOneById(this.urlParams.id);

				if (prl) {
					const settings = Object.assign({}, prl.getStorageItem().settings);

					Object.keys(settings).forEach((k) => {
						if (settings[k].hidden) {
							delete settings[k];
						}
					});

					return API.v1.success({ settings });
				}
				return API.v1.notFound(`No App found by the id of: ${this.urlParams.id}`);
			},
		);

		this.api.post(
			':id/settings',
			{
				summary: 'Update App Settings',
				tags: ['Apps'],
				params: documentedParameters({ id: z.string().describe('ID of the installed app whose settings are updated.') }),
				authRequired: true,
				permissionsRequired: ['manage-apps'],
				body: ajv.compile<OperationParams<'POST', '/apps/:id/settings'>>({
					type: 'object',
					properties: {
						settings: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' } }, additionalProperties: true } },
					},
					required: ['settings'],
					additionalProperties: true,
				}),
				response: {
					200: settingsUpdatedResponse,
					400: validateBadRequestErrorResponse,
					401: validateUnauthorizedErrorResponse,
					404: validateNotFoundErrorResponse,
				},
			},
			async function action() {
				const prl = manager.getOneById(this.urlParams.id);

				if (!prl) {
					return API.v1.notFound(`No App found by the id of: ${this.urlParams.id}`);
				}

				const { settings } = prl.getStorageItem();

				const updated = [];

				for (const s of this.bodyParams.settings) {
					if (settings[s.id] && settings[s.id].value !== s.value) {
						await manager.getSettingsManager().updateAppSetting(this.urlParams.id, s);
						// Updating?
						updated.push(s);
					}
				}

				return API.v1.success({ updated });
			},
		);

		this.api.get(
			':id/settings/:settingId',
			{
				summary: 'Get an App Setting',
				tags: ['Apps'],
				params: documentedParameters({
					id: z.string().describe('ID of the installed app.'),
					settingId: z.string().describe('ID of the app setting to return.'),
				}),
				authRequired: true,
				permissionsRequired: ['manage-apps'],
				response: {
					200: settingResponse,
					400: validateBadRequestErrorResponse,
					401: validateUnauthorizedErrorResponse,
					404: validateNotFoundErrorResponse,
				},
			},
			function action() {
				try {
					const setting = manager.getSettingsManager().getAppSetting(this.urlParams.id, this.urlParams.settingId);

					return API.v1.success({ setting });
				} catch (e) {
					const message = e instanceof Error ? e.message : String(e);
					if (message.includes('No setting found')) {
						return API.v1.notFound(`No Setting found on the App by the id of: "${this.urlParams.settingId}"`);
					}
					if (message.includes('No App found')) {
						return API.v1.notFound(`No App found by the id of: ${this.urlParams.id}`);
					}
					return API.v1.failure(message);
				}
			},
		);

		this.api.post(
			':id/settings/:settingId',
			{
				summary: 'Update an App Setting',
				tags: ['Apps'],
				params: documentedParameters({
					id: z.string().describe('ID of the installed app.'),
					settingId: z.string().describe('ID of the app setting to update.'),
				}),
				authRequired: true,
				permissionsRequired: ['manage-apps'],
				body: ajv.compile<OperationParams<'POST', '/apps/:id/settings/:settingId'>>({
					type: 'object',
					properties: { setting: { type: 'object', additionalProperties: true } },
					required: ['setting'],
					additionalProperties: true,
				}),
				response: {
					200: validateSuccessResponse,
					400: validateBadRequestErrorResponse,
					401: validateUnauthorizedErrorResponse,
					404: validateNotFoundErrorResponse,
				},
			},
			async function action() {
				try {
					await manager.getSettingsManager().updateAppSetting(this.urlParams.id, this.bodyParams.setting);

					return API.v1.success();
				} catch (e) {
					const message = e instanceof Error ? e.message : String(e);
					if (message.includes('No setting found')) {
						return API.v1.notFound(`No Setting found on the App by the id of: "${this.urlParams.settingId}"`);
					}
					if (message.includes('No App found')) {
						return API.v1.notFound(`No App found by the id of: ${this.urlParams.id}`);
					}
					return API.v1.failure(message);
				}
			},
		);

		this.api.get(
			':id/apis',
			{
				summary: 'Get App APIs',
				tags: ['Apps'],
				params: documentedParameters({ id: z.string().describe('ID of the installed app whose registered APIs are listed.') }),
				authRequired: true,
				permissionsRequired: ['manage-apps'],
				response: {
					200: apisResponse,
					400: validateBadRequestErrorResponse,
					401: validateUnauthorizedErrorResponse,
					404: validateNotFoundErrorResponse,
				},
			},
			function action() {
				const prl = manager.getOneById(this.urlParams.id);

				if (prl) {
					return API.v1.success({
						apis: manager.getApiManager().listApis(this.urlParams.id),
					});
				}
				return API.v1.notFound(`No App found by the id of: ${this.urlParams.id}`);
			},
		);

		this.api.get(
			':id/status',
			{
				summary: 'Get App Status',
				tags: ['Apps'],
				params: documentedParameters({ id: z.string().describe('ID of the installed app whose status is returned.') }),
				authRequired: true,
				permissionsRequired: ['manage-apps'],
				response: {
					200: statusResponse,
					400: validateBadRequestErrorResponse,
					401: validateUnauthorizedErrorResponse,
					404: validateNotFoundErrorResponse,
				},
			},
			async function action() {
				const app = manager.getOneById(this.urlParams.id);

				if (!app) {
					return API.v1.notFound(`No App found by the id of: ${this.urlParams.id}`);
				}

				const response: { status: AppStatus; clusterStatus?: AppStatusReport[string] } = { status: await app.getStatus() };

				try {
					const clusterStatus = await fetchAppsStatusFromCluster();

					if (clusterStatus?.[app.getID()]) {
						response.clusterStatus = clusterStatus[app.getID()];
					}
				} catch (e) {
					orchestrator.getRocketChatLogger().warn({ msg: 'Could not fetch cluster status for app', appId: app.getID(), err: e });
				}

				return API.v1.success(response);
			},
		);

		this.api.post(
			':id/status',
			{
				summary: 'Update App Status',
				tags: ['Apps'],
				params: documentedParameters({ id: z.string().describe('ID of the installed app whose status is changed.') }),
				authRequired: true,
				permissionsRequired: ['manage-apps'],
				body: ajv.compile<OperationParams<'POST', '/apps/:id/status'>>({
					type: 'object',
					properties: { status: { type: 'string', minLength: 1 } },
					required: ['status'],
					additionalProperties: true,
				}),
				response: {
					200: statusChangeResponse,
					400: validateBadRequestErrorResponse,
					401: validateUnauthorizedErrorResponse,
					404: validateNotFoundErrorResponse,
				},
			},
			async function action() {
				const { id: appId } = this.urlParams;
				const { status } = this.bodyParams;

				const prl = manager.getOneById(appId);
				if (!prl) {
					return API.v1.notFound(`No App found by the id of: ${appId}`);
				}

				if (AppStatusUtils.isEnabled(status)) {
					try {
						await canEnableApp(prl.getStorageItem());
					} catch (error: unknown) {
						return API.v1.failure((error as Error).message);
					}
				}

				const result = await manager.changeStatus(prl.getID(), status);
				return API.v1.success({ status: result.getStatus() });
			},
		);
	}
}
