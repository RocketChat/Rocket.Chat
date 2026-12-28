import { ClientSafeError } from '@rocket.chat/core-services';
import type { IUser } from '@rocket.chat/core-typings';
import type { Updater } from '@rocket.chat/models';
import { onceTransactionCommitedSuccessfully, Subscriptions, Users } from '@rocket.chat/models';
import type { ClientSession } from 'mongodb';

import { trim } from '../../../lib/utils/stringUtils';
import { settings } from '../../settings';
import { notifyOnSubscriptionChangedByUserIdAndRoomType } from '../notifyListener';

const getCustomFieldsMeta = function (customFieldsMeta: string) {
	try {
		const meta: Record<string, any> = JSON.parse(customFieldsMeta);
		return meta;
	} catch (e) {
		throw new ClientSafeError('error-invalid-customfield-json', 'Invalid JSON for Custom Fields');
	}
};
export const saveCustomFieldsWithoutValidation = async function (
	userId: string,
	formData: Record<string, any>,
	options?: {
		_updater?: Updater<IUser>;
		session?: ClientSession;
	},
): Promise<void> {
	const customFieldsSetting = settings.get<string>('Accounts_CustomFields');
	if (!customFieldsSetting || trim(customFieldsSetting).length === 0) {
		return;
	}

	// configured custom fields in setting
	const customFieldsMeta = getCustomFieldsMeta(customFieldsSetting);

	const customFields = Object.fromEntries(
		Object.keys(formData)
			.filter((key) => Object.hasOwn(customFieldsMeta, key))
			.map((key) => [key, formData[key]]),
	);

	if (Object.keys(customFields).length === 0) {
		return;
	}

	const { _updater, session } = options || {};

	const updater = _updater || Users.getUpdater();
	// add modified records to updater
	Object.keys(customFields).forEach((fieldName) => {
		const fieldMeta = customFieldsMeta[fieldName];
		const fieldValue = customFields[fieldName];

		// @ts-expect-error TODO `Updater.set` does not support `customFields.${fieldName}` syntax
		updater.set(`customFields.${fieldName}`, fieldValue);

		const isBlankOptionalSelect =
			fieldMeta.type === 'select' &&
			(fieldValue === undefined || fieldValue === null || (typeof fieldValue === 'string' && trim(fieldValue) === '')) &&
			(!Array.isArray(fieldMeta.options) || !fieldMeta.options.includes(fieldValue));

		if (!fieldMeta.modifyRecordField) {
			return;
		}

		const { modifyRecordField } = fieldMeta;

		if (modifyRecordField.array) {
			if (!isBlankOptionalSelect) {
				updater.addToSet(modifyRecordField.field, fieldValue);
			}
		} else {
			updater.set(modifyRecordField.field, fieldValue);
		}
	});

	if (!_updater) {
		await Users.updateFromUpdater({ _id: userId }, updater, { session });
	}

	await onceTransactionCommitedSuccessfully(async () => {
		const setCustomFieldsResponse = await Subscriptions.updateCustomFieldsDirectMessagesByUserId(userId, customFields);
		if (setCustomFieldsResponse.modifiedCount) {
			void notifyOnSubscriptionChangedByUserIdAndRoomType(userId, 'd');
		}
	}, session);
};
