import type { SecurityLabelOptions } from '@rocket.chat/core-typings';
import { Field, FieldGroup, FieldLabel, FieldRow, MultiSelect, Select } from '@rocket.chat/fuselage-forms';
import { useTranslation } from 'react-i18next';

import { NO_CLASSIFICATION } from './securityLabelFieldsValue';
import type { SecurityLabelFieldsValue } from './securityLabelFieldsValue';

type SecurityLabelFieldsProps = {
	options: SecurityLabelOptions;
	value: SecurityLabelFieldsValue;
	onChange: (value: SecurityLabelFieldsValue) => void;
	/** What the classification select offers for no classification; absent when a classification must be picked */
	noClassificationText?: string;
	disabled?: boolean;
};

const NO_CATEGORY = 'none';

/**
 * Composes a label from what the options allow: a classification, then the categories of each tag, which stay
 * disabled until a classification is picked.
 */
const SecurityLabelFields = ({ options, value, onChange, noClassificationText, disabled = false }: SecurityLabelFieldsProps) => {
	const { t } = useTranslation();

	const classificationOptions: [string, string][] = [
		...(noClassificationText ? [[NO_CLASSIFICATION, noClassificationText] as [string, string]] : []),
		...[...options.classifications].reverse().map(({ lacv, marking }): [string, string] => [String(lacv), marking]),
	];
	const categoriesDisabled = disabled || value.classification === NO_CLASSIFICATION;

	const setCategories = (index: number, picked: string[]) =>
		onChange({ ...value, categories: options.tags.map((_, tag) => (tag === index ? picked : (value.categories[tag] ?? []))) });

	return (
		<FieldGroup>
			<Field>
				<FieldLabel>{t('ABAC_Classification')}</FieldLabel>
				<FieldRow>
					<Select
						options={classificationOptions}
						value={value.classification}
						onChange={(key) => onChange({ ...value, classification: String(key) })}
						placeholder={t('ABAC_Select_Label')}
						disabled={disabled}
					/>
				</FieldRow>
			</Field>
			{options.tags.map(({ tagSetId, name, singleSelection, categories }, index) => {
				const tagOptions = categories.map(({ lacv, name }): [string, string] => [lacv, name]);
				const picked = value.categories[index] ?? [];
				return (
					<Field key={`${tagSetId}|${name}`}>
						<FieldLabel>{name}</FieldLabel>
						<FieldRow>
							{singleSelection ? (
								<Select
									options={[[NO_CATEGORY, t('None')], ...tagOptions]}
									value={picked[0] ?? NO_CATEGORY}
									onChange={(key) => setCategories(index, key === NO_CATEGORY ? [] : [String(key)])}
									disabled={categoriesDisabled}
								/>
							) : (
								<MultiSelect
									options={tagOptions}
									value={picked}
									onChange={(keys) => setCategories(index, keys.map(String))}
									disabled={categoriesDisabled}
								/>
							)}
						</FieldRow>
					</Field>
				);
			})}
		</FieldGroup>
	);
};

export default SecurityLabelFields;
