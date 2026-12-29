import { ClientSafeError } from '@rocket.chat/core-services';
import type { ISetting, ISettingColor } from '@rocket.chat/core-typings';
import { isSettingCode, isSettingColor } from '@rocket.chat/core-typings';
import { Settings } from '@rocket.chat/models';
import { isRecord } from '@rocket.chat/tools';

import { settings } from '..';
import { getSettingPermissionId } from '../../../lib/authorization';
import { hasPermissionAsync } from '../../lib/authorization/hasPermission';
import { notifyOnSettingChangedById } from '../../lib/notifyListener';
import { validateSettingRules } from '../../lib/settingValidationRules';
import { disableCustomScripts } from '../../lib/shared/disableCustomScripts';
import { checkSettingValueBounds } from '../checkSettingValueBonds';
import { updateAuditedByUser } from './auditedSettingUpdates';

const checkJSON = (value: string) => {
	if (value === '') {
		return;
	}

	try {
		JSON.parse(value);
	} catch (_) {
		throw new ClientSafeError('Invalid JSON provided');
	}
};

const assertValidSettingValue = (isValid: boolean, value: ISetting['value']) => {
	if (!isValid) {
		throw new ClientSafeError('error-invalid-setting-value', `Invalid setting value ${JSON.stringify(value)}`, {
			method: 'saveSettings',
		});
	}
};

export type SaveSettingsAudit = {
	username: string;
	ip: string;
	useragent: string;
};

export const saveSettingsBulk = async (
	uid: string,
	params: { _id: ISetting['_id']; value: ISetting['value']; editor?: ISettingColor['editor'] }[],
	audit: SaveSettingsAudit,
): Promise<void> => {
	const settingsNotAllowed: ISetting['_id'][] = [];

	const editPrivilegedSetting = await hasPermissionAsync(uid, 'edit-privileged-setting');
	const manageSelectedSettings = await hasPermissionAsync(uid, 'manage-selected-settings');

	// if the id contains Organization_Name then change the Site_Name
	const orgName = params.find(({ _id }) => _id === 'Organization_Name');

	if (orgName) {
		// check if the site name is still the default value or ifs the same as organization name
		const siteName = await Settings.findOneById('Site_Name');

		if (siteName?.value === siteName?.packageValue || siteName?.value === settings.get('Organization_Name')) {
			params.push({
				_id: 'Site_Name',
				value: orgName.value,
			});
		}
	}

	await Promise.all(
		params.map(async ({ _id, value }) => {
			if (!editPrivilegedSetting && !(manageSelectedSettings && (await hasPermissionAsync(uid, getSettingPermissionId(_id))))) {
				return settingsNotAllowed.push(_id);
			}

			// Disable custom scripts in cloud trials to prevent phishing campaigns
			if (disableCustomScripts() && /^Custom_Script_/.test(_id)) {
				return settingsNotAllowed.push(_id);
			}

			const setting = await Settings.findOneById(_id);
			// Verify the value is what it should be
			switch (setting?.type) {
				case 'roomPick':
					assertValidSettingValue(value === '' || (Array.isArray(value) && value.every(isRecord)), value);
					break;
				case 'boolean':
					assertValidSettingValue(typeof value === 'boolean', value);
					break;
				case 'timespan':
				case 'int':
				case 'range':
					assertValidSettingValue(Number.isInteger(value), value);
					checkSettingValueBounds(setting, value);
					break;
				case 'multiSelect':
				case 'multiLookup':
					assertValidSettingValue(Array.isArray(value), value);
					break;
				case 'code':
					assertValidSettingValue(typeof value === 'string', value);
					if (isSettingCode(setting) && setting.code === 'application/json') {
						checkJSON(value as string);
					}
					break;
				default:
					assertValidSettingValue(typeof value === 'string', value);
					break;
			}
		}),
	);

	if (settingsNotAllowed.length) {
		throw new ClientSafeError('error-action-not-allowed', 'Editing settings is not allowed', {
			method: 'saveSettings',
			settingIds: settingsNotAllowed,
		});
	}

	validateSettingRules(params);

	const auditSettingOperation = updateAuditedByUser({
		_id: uid,
		username: audit.username,
		ip: audit.ip,
		useragent: audit.useragent,
	});

	const promises = params.map(async ({ _id, value, editor }) => {
		const valueResult = await auditSettingOperation(Settings.updateValueNotBlockedById, _id, value);

		if (!editor) {
			return Boolean(valueResult?.modifiedCount);
		}

		const setting = await Settings.findOneById(_id, { projection: { type: 1 } });
		if (!setting || !isSettingColor(setting)) {
			return Boolean(valueResult?.modifiedCount);
		}

		const { modifiedCount } = await Settings.updateOptionsById<ISettingColor>(_id, { editor });
		return Boolean(valueResult?.modifiedCount) || Boolean(modifiedCount);
	});

	(await Promise.all(promises)).forEach((changed, index) => {
		if (changed) {
			void notifyOnSettingChangedById(params[index]._id);
		}
	});
};
