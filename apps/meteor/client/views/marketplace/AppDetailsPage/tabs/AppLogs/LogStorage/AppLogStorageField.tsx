import type { AppLogStoragePolicy } from '@rocket.chat/core-typings';
import type { SelectOption } from '@rocket.chat/fuselage';
import { Field, FieldLabel, FieldRow, Select } from '@rocket.chat/fuselage';
import type { TranslationKey } from '@rocket.chat/ui-contexts';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

const POLICY_LABELS = {
	all: 'App_log_storage_policy_all',
	errors: 'App_log_storage_policy_errors',
	none: 'App_log_storage_policy_none',
} as const satisfies Record<AppLogStoragePolicy, TranslationKey>;

const isAppLogStoragePolicy = (key: string): key is AppLogStoragePolicy => Object.hasOwn(POLICY_LABELS, key);

export type AppLogStorageFieldProps = {
	policy: AppLogStoragePolicy;
	disabled?: boolean;
	onChange: (policy: AppLogStoragePolicy) => void;
};

const AppLogStorageField = ({ policy, disabled, onChange }: AppLogStorageFieldProps) => {
	const { t } = useTranslation();
	const fieldId = useId();

	const options: SelectOption[] = [
		['all', t(POLICY_LABELS.all)],
		['errors', t(POLICY_LABELS.errors)],
		['none', t(POLICY_LABELS.none)],
	];

	return (
		<Field>
			<FieldLabel htmlFor={fieldId}>{t('App_log_storage')}</FieldLabel>
			<FieldRow>
				<Select
					id={fieldId}
					options={options}
					value={policy}
					disabled={disabled}
					onChange={(key) => isAppLogStoragePolicy(key) && onChange(key)}
				/>
			</FieldRow>
		</Field>
	);
};

export default AppLogStorageField;
