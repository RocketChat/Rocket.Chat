import type { CloudRegistrationIntentData, CloudConfirmationPollData, CloudRegistrationStatus } from '@rocket.chat/core-typings';

import { ajv, ajvQuery } from './Ajv.js';

type CloudManualRegister = {
	cloudBlob: string;
};

const CloudManualRegisterSchema = {
	type: 'object',
	properties: {
		cloudBlob: {
			type: 'string',
		},
	},
	required: ['cloudBlob'],
	additionalProperties: false,
};

export const isCloudManualRegisterProps = ajv.compile<CloudManualRegister>(CloudManualRegisterSchema);

type CloudCreateRegistrationIntent = {
	resend: boolean;
	email: string;
};

const CloudCreateRegistrationIntentSchema = {
	type: 'object',
	properties: {
		resend: {
			type: 'boolean',
		},
		email: {
			type: 'string',
		},
	},
	required: ['resend', 'email'],
	additionalProperties: false,
};

export const isCloudCreateRegistrationIntentProps = ajv.compile<CloudCreateRegistrationIntent>(CloudCreateRegistrationIntentSchema);

type CloudConfirmationPoll = {
	deviceCode: string;
	resend?: string;
};

const CloudConfirmationPollSchema = {
	type: 'object',
	properties: {
		deviceCode: {
			type: 'string',
			minLength: 1,
			description: 'Device code returned when the workspace registration was started, used to poll its confirmation.',
		},
	},
	required: ['deviceCode'],
	additionalProperties: false,
};

export const isCloudConfirmationPollProps = ajvQuery.compile<CloudConfirmationPoll>(CloudConfirmationPollSchema);

type CloudConnectWorkspace = { token: string };

const CloudConnectWorkspaceSchema = {
	type: 'object',
	properties: {
		token: {
			type: 'string',
			minLength: 1,
		},
	},
	required: ['token'],
	additionalProperties: false,
};

export const isCloudConnectWorkspaceProps = ajv.compile<CloudConnectWorkspace>(CloudConnectWorkspaceSchema);

export type CloudEndpoints = {
	'/v1/cloud.manualRegister': {
		POST: (params: CloudManualRegister) => void;
	};
	'/v1/cloud.createRegistrationIntent': {
		POST: (params: CloudCreateRegistrationIntent) => {
			intentData: CloudRegistrationIntentData;
		};
	};
	'/v1/cloud.registerPreIntent': {
		POST: () => {
			offline: boolean;
		};
	};
	'/v1/cloud.confirmationPoll': {
		GET: (params: CloudConfirmationPoll) => {
			pollData: CloudConfirmationPollData;
		};
	};
	'/v1/cloud.registrationStatus': {
		GET: () => { registrationStatus: CloudRegistrationStatus };
	};
	'/v1/cloud.workspaceRegisterData': {
		GET: () => { registerData: string };
	};
	'/v1/cloud.syncWorkspace': {
		POST: () => { success: boolean };
	};
	'/v1/cloud.removeLicense': {
		POST: () => { success: boolean };
	};
	'/v1/cloud.connectWorkspace': {
		POST: (params: CloudConnectWorkspace) => { success: boolean };
	};
};
