import type { IApi } from '@rocket.chat/apps-engine/definition/api';
import type { IApiEndpointMetadata } from '@rocket.chat/apps-engine/definition/api/IApiEndpointMetadata';
import type { IExternalComponent } from '@rocket.chat/apps-engine/definition/externalComponent/IExternalComponent';
import type { IOutboundMessageProviders } from '@rocket.chat/apps-engine/definition/outboundCommunication';
import type { IProcessor } from '@rocket.chat/apps-engine/definition/scheduler';
import type { ISetting, ISettingSelectValue } from '@rocket.chat/apps-engine/definition/settings';
import type { ISlashCommand } from '@rocket.chat/apps-engine/definition/slashcommands';
import type { IUIActionButtonDescriptor } from '@rocket.chat/apps-engine/definition/ui';
import type { IVideoConfProvider } from '@rocket.chat/apps-engine/definition/videoConfProviders';
import { z } from 'zod';

import { request, shaped, type } from '../../rpc/contract';

/** The resources an app registers arrive without their functions, which stay in the subprocess. */
const slashCommandShape = shaped<ISlashCommand>()({ command: z.string() });
const apiShape = shaped<IApi>()({ endpoints: z.array(z.looseObject({ path: z.string() })) });
const processorShape = shaped<IProcessor>()({ id: z.string() });
const buttonShape = shaped<IUIActionButtonDescriptor>()({ actionId: z.string() });
const externalComponentShape = shaped<IExternalComponent>()({ name: z.string() });
const videoConfProviderShape = shaped<IVideoConfProvider>()({ name: z.string() });
const outboundProviderShape = shaped<IOutboundMessageProviders>()({ name: z.string(), type: z.string() });
const settingShape = shaped<ISetting>()({ id: z.string() });
const selectValueShape = shaped<ISettingSelectValue>()({ key: z.string() });

/** The host resources of an app: what it registers at start, and its own settings. */
export const appResource = {
	provideSlashCommand: request({
		input: z.strictObject({ command: slashCommandShape }),
		output: type<void>(),
	}),
	modifySlashCommand: request({
		input: z.strictObject({ command: slashCommandShape }),
		output: type<void>(),
	}),
	enableSlashCommand: request({
		input: z.strictObject({ command: z.string() }),
		output: type<void>(),
	}),
	disableSlashCommand: request({
		input: z.strictObject({ command: z.string() }),
		output: type<void>(),
	}),
	provideApi: request({
		input: z.strictObject({ api: apiShape }),
		output: type<void>(),
	}),
	listApis: request({
		input: z.strictObject({}),
		output: type<IApiEndpointMetadata[]>(),
	}),
	registerProcessors: request({
		input: z.strictObject({ processors: z.array(processorShape) }),
		output: type<void | string[]>(),
	}),
	registerActionButton: request({
		input: z.strictObject({ button: buttonShape }),
		output: type<void>(),
	}),
	registerExternalComponent: request({
		input: z.strictObject({ externalComponent: externalComponentShape }),
		output: type<void>(),
	}),
	provideVideoConfProvider: request({
		input: z.strictObject({ provider: videoConfProviderShape }),
		output: type<void>(),
	}),
	registerOutboundProvider: request({
		input: z.strictObject({ provider: outboundProviderShape }),
		output: type<void>(),
	}),
	provideSetting: request({
		input: z.strictObject({ setting: settingShape }),
		output: type<void>(),
	}),
	getSettingById: request({
		input: z.strictObject({ id: z.string() }),
		output: type<ISetting | undefined>(),
	}),
	updateSettingValue: request({
		input: z.strictObject({ id: z.string(), value: z.any() }),
		output: type<void>(),
	}),
	updateSettingSelectOptions: request({
		input: z.strictObject({ id: z.string(), values: z.array(selectValueShape).optional() }),
		output: type<void>(),
	}),
};
