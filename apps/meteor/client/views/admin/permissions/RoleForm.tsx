import type { SelectOption } from '@rocket.chat/fuselage';
import { Field, FieldLabel, FieldRow, FieldError, FieldHint, TextInput, Select, ToggleSwitch } from '@rocket.chat/fuselage';
import { useId, useMemo } from 'react';
import { useFormContext, Controller, useFormState } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import type { EditRolePageFormData } from './EditRolePage';

export type RoleFormProps = {
	className?: string;
	editing?: boolean;
	isProtected?: boolean;
	isDisabled?: boolean;
};

const RoleForm = ({ className, editing = false, isProtected = false, isDisabled = false }: RoleFormProps) => {
	const { t } = useTranslation();
	const scopeField = useId();
	const nameField = useId();
	const descriptionField = useId();
	const mandatory2faField = useId();
	const { register, control } = useFormContext<EditRolePageFormData>();
	const { errors } = useFormState({ control });

	const options: SelectOption[] = useMemo(
		() => [
			['Users', t('Global')],
			['Subscriptions', t('Rooms')],
		],
		[t],
	);

	return (
		<>
			<Field className={className}>
				<FieldLabel htmlFor={nameField}>{t('Role')}</FieldLabel>
				<FieldRow>
					<TextInput
						id={nameField}
						disabled={editing || isDisabled}
						placeholder={t('Role')}
						{...register('name', { required: t('Required_field', { field: t('Role') }) })}
					/>
				</FieldRow>
				{errors?.name && <FieldError>{errors.name.message}</FieldError>}
			</Field>
			<Field className={className}>
				<FieldLabel htmlFor={descriptionField}>{t('Description')}</FieldLabel>
				<FieldRow>
					<TextInput
						id={descriptionField}
						aria-describedby={`${descriptionField}-hint`}
						placeholder={t('Description')}
						disabled={isDisabled}
						{...register('description')}
					/>
				</FieldRow>
				<FieldHint id={`${descriptionField}-hint`}>{t('Leave_the_description_field_blank_if_you_dont_want_to_show_the_role')}</FieldHint>
			</Field>
			<Field className={className}>
				<FieldLabel htmlFor={scopeField}>{t('Scope')}</FieldLabel>
				<FieldRow>
					<Controller
						name='scope'
						control={control}
						render={({ field }) => (
							<Select id={scopeField} {...field} options={options} disabled={isProtected || isDisabled} placeholder={t('Scope')} />
						)}
					/>
				</FieldRow>
			</Field>
			<Field className={className}>
				<FieldRow>
					<FieldLabel htmlFor={mandatory2faField}>{t('Users must use Two Factor Authentication')}</FieldLabel>
					<Controller
						name='mandatory2fa'
						control={control}
						render={({ field: { value, ...field } }) => (
							<ToggleSwitch id={mandatory2faField} {...field} checked={value} disabled={isDisabled} />
						)}
					/>
				</FieldRow>
			</Field>
		</>
	);
};

export default RoleForm;
