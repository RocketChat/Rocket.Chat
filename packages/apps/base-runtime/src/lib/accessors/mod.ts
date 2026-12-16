import type { IApiExtend } from '@rocket.chat/apps-engine/definition/accessors/IApiExtend';
import type { IAppAccessors } from '@rocket.chat/apps-engine/definition/accessors/IAppAccessors';
import type { IConfigurationExtend } from '@rocket.chat/apps-engine/definition/accessors/IConfigurationExtend';
import type { IConfigurationModify } from '@rocket.chat/apps-engine/definition/accessors/IConfigurationModify';
import type { IEnvironmentRead } from '@rocket.chat/apps-engine/definition/accessors/IEnvironmentRead';
import type { IEnvironmentWrite } from '@rocket.chat/apps-engine/definition/accessors/IEnvironmentWrite';
import type { IExternalComponentsExtend } from '@rocket.chat/apps-engine/definition/accessors/IExternalComponentsExtend';
import type { IHttp, IHttpExtend } from '@rocket.chat/apps-engine/definition/accessors/IHttp';
import type { IModify } from '@rocket.chat/apps-engine/definition/accessors/IModify';
import type { INotifier } from '@rocket.chat/apps-engine/definition/accessors/INotifier';
import type { IOutboundCommunicationProviderExtend } from '@rocket.chat/apps-engine/definition/accessors/IOutboundCommunicationProviderExtend';
import type { IPersistence } from '@rocket.chat/apps-engine/definition/accessors/IPersistence';
import type { IRead } from '@rocket.chat/apps-engine/definition/accessors/IRead';
import type { ISchedulerExtend } from '@rocket.chat/apps-engine/definition/accessors/ISchedulerExtend';
import type { ISettingsExtend } from '@rocket.chat/apps-engine/definition/accessors/ISettingsExtend';
import type { ISlashCommandsExtend } from '@rocket.chat/apps-engine/definition/accessors/ISlashCommandsExtend';
import type { ISlashCommandsModify } from '@rocket.chat/apps-engine/definition/accessors/ISlashCommandsModify';
import type { IUIExtend } from '@rocket.chat/apps-engine/definition/accessors/IUIExtend';
import type { IVideoConfProvidersExtend } from '@rocket.chat/apps-engine/definition/accessors/IVideoConfProvidersExtend';
import type { IApi } from '@rocket.chat/apps-engine/definition/api/IApi';
import type { IApiEndpointMetadata } from '@rocket.chat/apps-engine/definition/api/IApiEndpointMetadata';
import type {
	IOutboundPhoneMessageProvider,
	IOutboundEmailMessageProvider,
} from '@rocket.chat/apps-engine/definition/outboundCommunication/IOutboundCommsProvider';
import type { IProcessor } from '@rocket.chat/apps-engine/definition/scheduler/IProcessor';
import type { ISlashCommand } from '@rocket.chat/apps-engine/definition/slashcommands/ISlashCommand';
import type { IVideoConfProvider } from '@rocket.chat/apps-engine/definition/videoConfProviders/IVideoConfProvider';

import { AppObjectRegistry } from '../../AppObjectRegistry';
import { createHostClient } from '../host';
import * as Messenger from '../messenger';
import { EnvironmentalVariableRead } from './environment/EnvironmentalVariableRead';
import { EnvironmentRead } from './environment/EnvironmentRead';
import { EnvironmentWrite } from './environment/EnvironmentWrite';
import { ServerSettingRead } from './environment/ServerSettingRead';
import { ServerSettingsModify } from './environment/ServerSettingsModify';
import { ServerSettingUpdater } from './environment/ServerSettingUpdater';
import { SettingRead } from './environment/SettingRead';
import { SettingUpdater } from './environment/SettingUpdater';
import { HttpExtend } from './extenders/HttpExtender';
import { Http } from './http';
import { ModerationModify } from './modify/ModerationModify';
import { ModifyCreator } from './modify/ModifyCreator';
import { ModifyDeleter } from './modify/ModifyDeleter';
import { ModifyExtender } from './modify/ModifyExtender';
import { ModifyUpdater } from './modify/ModifyUpdater';
import { OAuthAppsModify } from './modify/OAuthAppsModify';
import { SchedulerModify } from './modify/SchedulerModify';
import { UIController } from './modify/UIController';
import { Notifier } from './notifier';
import { Persistence } from './Persistence';
import { CallHistoryRead } from './read/CallHistoryRead';
import { CloudWorkspaceRead } from './read/CloudWorkspaceRead';
import { ContactRead } from './read/ContactRead';
import { ExperimentalRead } from './read/ExperimentalRead';
import { LivechatRead } from './read/LivechatRead';
import { MessageRead } from './read/MessageRead';
import { OAuthAppsReader } from './read/OAuthAppsReader';
import { PersistenceRead } from './read/PersistenceRead';
import { Reader } from './read/Reader';
import { RoleRead } from './read/RoleRead';
import { RoomRead } from './read/RoomRead';
import { ThreadRead } from './read/ThreadRead';
import { UploadRead } from './read/UploadRead';
import { UserRead } from './read/UserRead';
import { VideoConferenceRead } from './read/VideoConferenceRead';

const httpMethods = ['get', 'post', 'put', 'delete', 'head', 'options', 'patch'] as const;

// We need to create this object first thing, as we'll handle references to it later on
if (!AppObjectRegistry.has('apiEndpoints')) {
	AppObjectRegistry.set('apiEndpoints', []);
}

export class AppAccessors {
	private defaultAppAccessors?: IAppAccessors;

	private environmentRead?: IEnvironmentRead;

	private environmentWriter?: IEnvironmentWrite;

	private configModifier?: IConfigurationModify;

	private configExtender?: IConfigurationExtend;

	private reader?: IRead;

	private modifier?: IModify;

	private persistence?: IPersistence;

	private creator?: ModifyCreator;

	private updater?: ModifyUpdater;

	private extender?: ModifyExtender;

	private httpExtend: IHttpExtend = new HttpExtend();

	private http?: IHttp;

	private notifier?: INotifier;

	constructor(private readonly senderFn: typeof Messenger.sendRequest) {
		// `getReader()` bakes the notifier into the Reader, so the notifier has to be
		// resolvable before this line runs -- `getNotifier()` creates it on demand.
		this.http = new Http(this.getReader(), this.getPersistence(), this.httpExtend, createHostClient(this.senderFn));
	}

	public getSenderFn() {
		return this.senderFn;
	}

	public getEnvironmentRead(): IEnvironmentRead {
		if (!this.environmentRead) {
			// App settings, server settings and environment variables all run locally now; app
			// settings reach the host ProxiedApp storage item through the internal AppResourceBridge.
			this.environmentRead = new EnvironmentRead(
				new SettingRead(createHostClient(this.senderFn)),
				new ServerSettingRead(createHostClient(this.senderFn)),
				new EnvironmentalVariableRead(createHostClient(this.senderFn)),
			);
		}

		return this.environmentRead;
	}

	public getEnvironmentWrite() {
		if (!this.environmentWriter) {
			this.environmentWriter = new EnvironmentWrite(
				new SettingUpdater(createHostClient(this.senderFn)),
				new ServerSettingUpdater(createHostClient(this.senderFn)),
			);
		}

		return this.environmentWriter;
	}

	public getConfigurationModify() {
		if (!this.configModifier) {
			const host = createHostClient(this.senderFn);

			const slashCommandsModify: ISlashCommandsModify = {
				modifySlashCommand(slashcommand: ISlashCommand) {
					// Store the slashcommand instance to use when the Apps-Engine calls the slashcommand
					AppObjectRegistry.set(`slashcommand:${slashcommand.command}`, slashcommand);

					return host.request('appResource.modifySlashCommand', { command: slashcommand });
				},
				disableSlashCommand(command: string) {
					return host.request('appResource.disableSlashCommand', { command });
				},
				enableSlashCommand(command: string) {
					return host.request('appResource.enableSlashCommand', { command });
				},
			};

			this.configModifier = {
				scheduler: new SchedulerModify(createHostClient(this.senderFn)),
				slashCommands: slashCommandsModify,
				serverSettings: new ServerSettingsModify(createHostClient(this.senderFn)),
			};
		}

		return this.configModifier;
	}

	public getConfigurationExtend() {
		if (!this.configExtender) {
			const host = createHostClient(this.senderFn);

			const apiExtend: IApiExtend = {
				async provideApi(api: IApi) {
					const apiEndpoints = AppObjectRegistry.get<IApiEndpointMetadata[]>('apiEndpoints');

					api.endpoints.forEach((endpoint) => {
						endpoint._availableMethods = httpMethods.filter((method) => typeof endpoint[method] === 'function');

						// We need to keep a reference to the endpoint around for us to call the executor later
						AppObjectRegistry.set(`api:${endpoint.path}`, endpoint);
					});

					await host.request('appResource.provideApi', { api });

					// Let's call the listApis method to cache the info from the endpoints
					// Also, since this is a side-effect, we do it async so we can return to the caller
					host
						.request('appResource.listApis', {})
						.then((endpoints) => apiEndpoints.push(...endpoints))
						.catch(() => undefined);
				},
			};

			const schedulerExtend: ISchedulerExtend = {
				registerProcessors(processors: IProcessor[]) {
					// Store the processor instance to use when the Apps-Engine calls the processor
					processors.forEach((processor) => {
						AppObjectRegistry.set(`scheduler:${processor.id}`, processor);
					});

					return host.request('appResource.registerProcessors', { processors });
				},
			};

			const videoConfProviders: IVideoConfProvidersExtend = {
				provideVideoConfProvider(provider: IVideoConfProvider) {
					// Store the videoConfProvider instance to use when the Apps-Engine calls the videoConfProvider
					AppObjectRegistry.set(`videoConfProvider:${provider.name}`, provider);

					return host.request('appResource.provideVideoConfProvider', { provider });
				},
			};

			const outboundCommunication: IOutboundCommunicationProviderExtend = {
				registerEmailProvider(provider: IOutboundEmailMessageProvider) {
					AppObjectRegistry.set(`outboundCommunication:${provider.name}-${provider.type}`, provider);
					return host.request('appResource.registerOutboundProvider', { provider });
				},
				registerPhoneProvider(provider: IOutboundPhoneMessageProvider) {
					AppObjectRegistry.set(`outboundCommunication:${provider.name}-${provider.type}`, provider);
					return host.request('appResource.registerOutboundProvider', { provider });
				},
			};

			const slashCommandsExtend: ISlashCommandsExtend = {
				provideSlashCommand(slashcommand: ISlashCommand) {
					// Store the slashcommand instance to use when the Apps-Engine calls the slashcommand
					AppObjectRegistry.set(`slashcommand:${slashcommand.command}`, slashcommand);

					return host.request('appResource.provideSlashCommand', { command: slashcommand });
				},
			};

			const ui: IUIExtend = {
				// `registerButton` is a synchronous `void` in the interface, but the host registration
				// is async over the bridge; fire-and-forget matches the contract. The host manager
				// logs-and-refuses rather than throwing, so there is no rejection to surface here.
				registerButton(button) {
					void host.request('appResource.registerActionButton', { button }).catch(() => undefined);
				},
			};

			const settings: ISettingsExtend = {
				provideSetting(setting) {
					return host.request('appResource.provideSetting', { setting });
				},
			};

			const externalComponents: IExternalComponentsExtend = {
				register(externalComponent) {
					return host.request('appResource.registerExternalComponent', { externalComponent });
				},
			};

			this.configExtender = {
				ui,
				http: this.httpExtend,
				settings,
				externalComponents,
				api: apiExtend,
				scheduler: schedulerExtend,
				videoConfProviders,
				outboundCommunication,
				slashCommands: slashCommandsExtend,
			};
		}

		return this.configExtender;
	}

	public getDefaultAppAccessors() {
		if (!this.defaultAppAccessors) {
			this.defaultAppAccessors = {
				environmentReader: this.getEnvironmentRead(),
				environmentWriter: this.getEnvironmentWrite(),
				reader: this.getReader(),
				http: this.getHttp(),
				providedApiEndpoints: AppObjectRegistry.get<IApiEndpointMetadata[]>('apiEndpoints') as IApiEndpointMetadata[],
			};
		}

		return this.defaultAppAccessors;
	}

	public getReader() {
		if (!this.reader) {
			const environmentReader = new EnvironmentRead(
				new SettingRead(createHostClient(this.senderFn)),
				new ServerSettingRead(createHostClient(this.senderFn)),
				new EnvironmentalVariableRead(createHostClient(this.senderFn)),
			);

			this.reader = new Reader(
				environmentReader,
				new MessageRead(createHostClient(this.senderFn)),
				new PersistenceRead(createHostClient(this.senderFn)),
				new RoomRead(createHostClient(this.senderFn)),
				new UserRead(createHostClient(this.senderFn)),
				this.getNotifier(),
				new LivechatRead(createHostClient(this.senderFn)),
				new UploadRead(createHostClient(this.senderFn)),
				new CloudWorkspaceRead(createHostClient(this.senderFn)),
				new VideoConferenceRead(createHostClient(this.senderFn)),
				new ContactRead(createHostClient(this.senderFn)),
				new OAuthAppsReader(createHostClient(this.senderFn)),
				new ThreadRead(createHostClient(this.senderFn)),
				new RoleRead(createHostClient(this.senderFn)),
				new ExperimentalRead(this.senderFn),
				new CallHistoryRead(createHostClient(this.senderFn)),
			);
		}

		return this.reader;
	}

	public getModifier() {
		if (!this.modifier) {
			this.modifier = {
				getCreator: this.getCreator.bind(this),
				getUpdater: this.getUpdater.bind(this),
				getExtender: this.getExtender.bind(this),
				getDeleter: () => new ModifyDeleter(this.senderFn),
				getNotifier: () => this.getNotifier(),
				getUiController: () => new UIController(createHostClient(this.senderFn)),
				getScheduler: () => new SchedulerModify(createHostClient(this.senderFn)),
				getOAuthAppsModifier: () => new OAuthAppsModify(createHostClient(this.senderFn)),
				getModerationModifier: () => new ModerationModify(createHostClient(this.senderFn)),
			};
		}

		return this.modifier;
	}

	public getPersistence() {
		if (!this.persistence) {
			this.persistence = new Persistence(createHostClient(this.senderFn));
		}

		return this.persistence;
	}

	public getHttp() {
		return this.http;
	}

	private getCreator() {
		if (!this.creator) {
			this.creator = new ModifyCreator(this.senderFn);
		}

		return this.creator;
	}

	private getUpdater() {
		if (!this.updater) {
			this.updater = new ModifyUpdater(this.senderFn);
		}

		return this.updater;
	}

	private getExtender() {
		if (!this.extender) {
			this.extender = new ModifyExtender(this.senderFn);
		}

		return this.extender;
	}

	private getNotifier(): INotifier {
		if (!this.notifier) {
			this.notifier = new Notifier(this.senderFn);
		}

		return this.notifier;
	}
}

export const AppAccessorsInstance = new AppAccessors(Messenger.sendRequest);
