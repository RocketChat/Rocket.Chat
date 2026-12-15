import type { XmppFormFieldType } from '@rocket.chat/core-typings';
import { ButtonGroup, IconButton } from '@rocket.chat/fuselage';
import {
	CheckBox,
	Field,
	FieldError,
	FieldGroup,
	FieldHint,
	FieldLabel,
	FieldRow,
	Select,
	TextAreaInput,
	TextInput,
} from '@rocket.chat/fuselage-forms';
import { Controller, useFormContext, useFormState, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import FormFieldSection from './layout/FormFieldSection';
import type { XmppFormEditorValue } from './lib/formEditorValue';
import { isListType, isRangedType, parseOptions } from './lib/formEditorValue';

const FIELD_VAR = /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/;
const MAX_OPTIONS = 100;

const FIELD_TYPES: XmppFormFieldType[] = ['text-single', 'text-multi', 'number', 'datetime', 'boolean', 'list-single', 'list-multi'];

export type XmppFormFieldEditorProps = {
	index: number;
	count: number;
	onMove: (from: number, to: number) => void;
	onRemove: (index: number) => void;
};

/**
 * Defines one field of a form: its name, label and type, whether it must be filled in, and the rules its type takes.
 */
const XmppFormFieldEditor = ({ index, count, onMove, onRemove }: XmppFormFieldEditorProps) => {
	const { t } = useTranslation();
	const { control, register, getValues } = useFormContext<XmppFormEditorValue>();
	const { errors } = useFormState({ control, name: `fields.${index}` });
	const type = useWatch({ control, name: `fields.${index}.type` });
	const label = useWatch({ control, name: `fields.${index}.label` });
	const fieldErrors = errors.fields?.[index];

	const typeOptions: [string, string][] = FIELD_TYPES.map((value) => [value, t(`XMPP_Form_Field_Type_${value}`)]);
	const name = label?.trim() || t('XMPP_Form_Field_Untitled', { position: index + 1 });

	return (
		<FormFieldSection
			title={name}
			actions={
				<ButtonGroup>
					<IconButton
						size='small'
						icon='arrow-up'
						title={t('XMPP_Form_Field_Move_Up', { name })}
						disabled={index === 0}
						onClick={() => onMove(index, index - 1)}
					/>
					<IconButton
						size='small'
						icon='arrow-down'
						title={t('XMPP_Form_Field_Move_Down', { name })}
						disabled={index === count - 1}
						onClick={() => onMove(index, index + 1)}
					/>
					<IconButton
						size='small'
						icon='trash'
						variant='secondary-danger'
						title={t('XMPP_Form_Field_Remove', { name })}
						disabled={count === 1}
						onClick={() => onRemove(index)}
					/>
				</ButtonGroup>
			}
		>
			<FieldGroup>
				<Field>
					<FieldLabel required>{t('XMPP_Form_Field_Label')}</FieldLabel>
					<FieldRow>
						<TextInput
							aria-required='true'
							error={fieldErrors?.label?.message}
							{...register(`fields.${index}.label`, {
								required: t('Required_field', { field: t('XMPP_Form_Field_Label') }),
								maxLength: { value: 200, message: t('XMPP_Form_Too_Long', { max: 200 }) },
							})}
						/>
					</FieldRow>
					{fieldErrors?.label && <FieldError>{fieldErrors.label.message}</FieldError>}
				</Field>
				<Field>
					<FieldLabel required>{t('XMPP_Form_Field_Name')}</FieldLabel>
					<FieldRow>
						<TextInput
							aria-required='true'
							error={fieldErrors?.var?.message}
							{...register(`fields.${index}.var`, {
								required: t('Required_field', { field: t('XMPP_Form_Field_Name') }),
								pattern: { value: FIELD_VAR, message: t('XMPP_Form_Field_Name_Invalid') },
								validate: (value) =>
									value === 'FORM_TYPE' || getValues('fields').some((field, other) => other !== index && field.var.trim() === value.trim())
										? t('XMPP_Form_Field_Name_Taken')
										: true,
							})}
						/>
					</FieldRow>
					<FieldHint>{t('XMPP_Form_Field_Name_Hint')}</FieldHint>
					{fieldErrors?.var && <FieldError>{fieldErrors.var.message}</FieldError>}
				</Field>
				<Field>
					<FieldLabel>{t('XMPP_Form_Field_Type')}</FieldLabel>
					<FieldRow>
						<Controller
							control={control}
							name={`fields.${index}.type`}
							render={({ field }) => <Select options={typeOptions} value={field.value} onChange={(value) => field.onChange(value)} />}
						/>
					</FieldRow>
				</Field>
				<Field>
					<FieldRow>
						<FieldLabel>{t('XMPP_Form_Field_Required')}</FieldLabel>
						<Controller
							control={control}
							name={`fields.${index}.required`}
							render={({ field }) => <CheckBox checked={field.value} onChange={(event) => field.onChange(event.currentTarget.checked)} />}
						/>
					</FieldRow>
				</Field>
				<Field>
					<FieldLabel>{t('XMPP_Form_Field_Description')}</FieldLabel>
					<FieldRow>
						<TextInput {...register(`fields.${index}.description`)} />
					</FieldRow>
				</Field>
				{isListType(type) && (
					<Field>
						<FieldLabel required>{t('XMPP_Form_Field_Options')}</FieldLabel>
						<FieldRow>
							<TextAreaInput
								rows={4}
								aria-required='true'
								error={fieldErrors?.options?.message}
								{...register(`fields.${index}.options`, {
									validate: (value) => {
										const values = parseOptions(value).map((option) => option.value);
										if (!values.length || values.length > MAX_OPTIONS) {
											return t('XMPP_Form_Field_Options_Count', { max: MAX_OPTIONS });
										}
										return new Set(values).size === values.length || t('XMPP_Form_Field_Options_Duplicate');
									},
								})}
							/>
						</FieldRow>
						<FieldHint>{t('XMPP_Form_Field_Options_Hint')}</FieldHint>
						{fieldErrors?.options && <FieldError>{fieldErrors.options.message}</FieldError>}
					</Field>
				)}
				{isRangedType(type) && (
					<>
						<Field>
							<FieldLabel>{t('XMPP_Form_Field_Min')}</FieldLabel>
							<FieldRow>
								<TextInput {...register(`fields.${index}.min`)} />
							</FieldRow>
							<FieldHint>{t(type === 'number' ? 'XMPP_Form_Field_Range_Number_Hint' : 'XMPP_Form_Field_Range_Datetime_Hint')}</FieldHint>
						</Field>
						<Field>
							<FieldLabel>{t('XMPP_Form_Field_Max')}</FieldLabel>
							<FieldRow>
								<TextInput {...register(`fields.${index}.max`)} />
							</FieldRow>
						</Field>
					</>
				)}
				{type === 'text-single' && (
					<Field>
						<FieldLabel>{t('XMPP_Form_Field_Pattern')}</FieldLabel>
						<FieldRow>
							<TextInput
								{...register(`fields.${index}.regex`, { maxLength: { value: 256, message: t('XMPP_Form_Too_Long', { max: 256 }) } })}
							/>
						</FieldRow>
						<FieldHint>{t('XMPP_Form_Field_Pattern_Hint')}</FieldHint>
						{fieldErrors?.regex && <FieldError>{fieldErrors.regex.message}</FieldError>}
					</Field>
				)}
			</FieldGroup>
		</FormFieldSection>
	);
};

export default XmppFormFieldEditor;
