import type { IXmppFormField } from '@rocket.chat/core-typings';
import {
	CheckBox,
	Field,
	FieldDescription,
	FieldError,
	FieldHint,
	FieldLabel,
	FieldRow,
	MultiSelect,
	Select,
	TextAreaInput,
	TextInput,
} from '@rocket.chat/fuselage-forms';
import { Controller, useFormContext, useFormState } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import DateTimeInput from './DateTimeInput';
import type { XmppFormInputValue } from './submittedValues';

export type FillXmppFormValue = {
	formId: string;
	values: XmppFormInputValue[];
};

/** The rule a single-line text follows, when its pattern compiles */
const patternOf = (regex: string | undefined): RegExp | undefined => {
	if (!regex) {
		return undefined;
	}
	try {
		return new RegExp(`^(?:${regex})$`, 'u');
	} catch {
		return undefined;
	}
};

export type XmppFormInputFieldProps = {
	field: IXmppFormField;
	index: number;
};

/**
 * One field of a form being filled in, with the input its type takes and the rules the form gives it.
 */
const XmppFormInputField = ({ field, index }: XmppFormInputFieldProps) => {
	const { t } = useTranslation();
	const { control } = useFormContext<FillXmppFormValue>();
	const { errors } = useFormState({ control, name: `values.${index}` });
	const error = errors.values?.[index]?.message;
	const options = (field.options ?? []).map(({ value, label }): [string, string] => [value, label]);
	const pattern = field.type === 'text-single' ? patternOf(field.regex) : undefined;

	const validate = (value: XmppFormInputValue): string | true => {
		const empty = Array.isArray(value) ? !value.length : typeof value === 'string' && !value.trim();
		if (field.required && field.type !== 'boolean' && empty) {
			return t('Required_field', { field: field.label });
		}
		if (empty || typeof value !== 'string') {
			return true;
		}
		if (pattern && !pattern.test(value)) {
			return t('XMPP_Form_Value_Pattern');
		}
		if (field.type === 'number') {
			const number = Number(value);
			if (Number.isNaN(number)) {
				return t('XMPP_Form_Value_Number');
			}
			if ((field.min !== undefined && number < Number(field.min)) || (field.max !== undefined && number > Number(field.max))) {
				return t('XMPP_Form_Value_Range', { min: field.min ?? '', max: field.max ?? '' });
			}
		}
		return true;
	};

	const range =
		(field.type === 'number' || field.type === 'datetime') && (field.min !== undefined || field.max !== undefined)
			? t('XMPP_Form_Value_Range', { min: field.min ?? '', max: field.max ?? '' })
			: undefined;

	return (
		<Field>
			<FieldLabel required={field.required && field.type !== 'boolean'}>{field.label}</FieldLabel>
			{field.description && <FieldDescription>{field.description}</FieldDescription>}
			<FieldRow>
				<Controller
					control={control}
					name={`values.${index}`}
					rules={{ validate }}
					render={({ field: input }) => {
						switch (field.type) {
							case 'boolean':
								return <CheckBox checked={input.value === true} onChange={(event) => input.onChange(event.currentTarget.checked)} />;
							case 'list-single':
								return (
									<Select options={options} value={String(input.value)} onChange={(value) => input.onChange(String(value))} error={error} />
								);
							case 'list-multi':
								return (
									<MultiSelect
										options={options}
										value={Array.isArray(input.value) ? input.value : []}
										onChange={(value) => input.onChange(value)}
										error={error}
									/>
								);
							case 'text-multi':
								return <TextAreaInput rows={4} value={String(input.value)} onChange={input.onChange} error={error} />;
							case 'datetime':
								return <DateTimeInput value={String(input.value)} onChange={input.onChange} error={error} />;
							default:
								return (
									<TextInput
										value={String(input.value)}
										onChange={input.onChange}
										inputMode={field.type === 'number' ? 'decimal' : undefined}
										error={error}
									/>
								);
						}
					}}
				/>
			</FieldRow>
			{range && <FieldHint>{range}</FieldHint>}
			{error && <FieldError>{error}</FieldError>}
		</Field>
	);
};

export default XmppFormInputField;
