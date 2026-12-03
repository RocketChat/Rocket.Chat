import type { ISetting } from '@rocket.chat/core-typings';
import { Settings, Users } from '@rocket.chat/models';

type WizardSettings = Array<ISetting>;

// What String() gives for a parsed query value, without calling a `toString` or `valueOf` the query itself set.
const toParamValue = (value: unknown): string => {
	if (Array.isArray(value)) {
		return value.map(toParamValue).join(',');
	}
	if (typeof value === 'object' && value !== null) {
		return Object.prototype.toString.call(value);
	}
	return String(value);
};

export const getSeatsRequestLink = async (url: string, params?: Record<string, unknown>): Promise<string> => {
	const workspaceId = await Settings.getValueById<string>('Cloud_Workspace_Id');
	const activeUsers = await Users.getActiveLocalUserCount();
	const wizardSettings: WizardSettings = await Settings.findSetupWizardSettings().toArray();

	const newUrl = new URL(url);

	if (workspaceId) {
		newUrl.searchParams.append('workspaceId', workspaceId);
	}

	if (activeUsers) {
		newUrl.searchParams.append('activeUsers', String(activeUsers));
	}

	wizardSettings.forEach(({ _id, value }) => {
		if (['Industry', 'Country', 'Size'].includes(_id) && typeof value === 'string' && value) {
			newUrl.searchParams.append(_id.toLowerCase(), value);
		}
	});

	if (params) {
		Object.entries(params).forEach(([key, value]) => {
			newUrl.searchParams.append(key, toParamValue(value));
		});
	}

	return newUrl.toString();
};
