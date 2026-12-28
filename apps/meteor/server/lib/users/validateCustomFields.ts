import { ClientSafeError } from '@rocket.chat/core-services';
import type { CustomFieldMetadata, IUser } from '@rocket.chat/core-typings';

import { trim } from '../../../lib/utils/stringUtils';
import { settings } from '../../settings';

export const validateCustomFields = function (fields: NonNullable<IUser['customFields']>) {
	// Special Case:
	// If an admin didn't set any custom fields there's nothing to validate against so consider any customFields valid
	if (trim(settings.get<string>('Accounts_CustomFields')) === '') {
		return;
	}

	let customFieldsMeta: Record<
		string,
		Pick<CustomFieldMetadata, 'required' | 'type' | 'maxLength' | 'minLength'> & { options?: unknown[] }
	>;
	try {
		customFieldsMeta = JSON.parse(settings.get('Accounts_CustomFields'));
	} catch {
		throw new ClientSafeError('error-invalid-customfield-json', 'Invalid JSON for Custom Fields');
	}

	if (!customFieldsMeta || typeof customFieldsMeta !== 'object' || Array.isArray(customFieldsMeta)) {
		throw new ClientSafeError('error-invalid-customfield-json', 'Invalid JSON for Custom Fields');
	}

	Object.keys(customFieldsMeta).forEach((fieldName) => {
		const field = customFieldsMeta[fieldName];
		if (!field || typeof field !== 'object' || Array.isArray(field)) {
			throw new ClientSafeError('error-invalid-customfield-json', 'Invalid JSON for Custom Fields');
		}

		const selectOptions = field.type === 'select' ? field.options : undefined;
		if (field.type === 'select' && !Array.isArray(selectOptions)) {
			throw new ClientSafeError('error-invalid-customfield-json', 'Invalid JSON for Custom Fields');
		}

		const value = Object.hasOwn(fields, fieldName) ? fields[fieldName] : undefined;
		if (value !== undefined && value !== null && !['string', 'number', 'boolean'].includes(typeof value)) {
			throw new ClientSafeError('error-user-registration-custom-field', `Value for field ${fieldName} is invalid`, {
				method: 'registerUser',
			});
		}

		const fieldValue = trim(value);

		if (field.required && fieldValue === '') {
			throw new ClientSafeError('error-user-registration-custom-field', `Field ${fieldName} is required`, { method: 'registerUser' });
		}

		const hasValue = typeof value === 'string' ? fieldValue !== '' : value !== undefined && value !== null;

		if (selectOptions && hasValue && !selectOptions.includes(value)) {
			throw new ClientSafeError('error-user-registration-custom-field', `Value for field ${fieldName} is invalid`, {
				method: 'registerUser',
			});
		}

		if (field.maxLength && fieldValue.length > field.maxLength) {
			throw new ClientSafeError('error-user-registration-custom-field', `Max length of field ${fieldName} ${field.maxLength}`, {
				method: 'registerUser',
			});
		}

		if (field.minLength && fieldValue.length > 0 && fieldValue.length < field.minLength) {
			throw new ClientSafeError('error-user-registration-custom-field', `Min length of field ${fieldName} ${field.minLength}`, {
				method: 'registerUser',
			});
		}
	});
};
