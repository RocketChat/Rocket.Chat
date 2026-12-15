import { Button, ButtonGroup, Field, FieldError, FieldHint, FieldLabel, FieldRow, TextInput } from '@rocket.chat/fuselage';
import { ContextualbarFooter, ContextualbarScrollableContent } from '@rocket.chat/ui-client';
import { useId } from 'react';
import { useFieldArray, useFormContext, useFormState } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import RoomFormAttributeFields from '../ABACRoomsTab/RoomFormAttributeFields';

const MAX_ATTRIBUTES = 10;

export type PeerClearanceFormData = {
	domain: string;
	attributes: { key: string; values: string[] }[];
};

export type PeerClearanceFormProps = {
	/** The domain is fixed: only its clearance changes */
	isEditing: boolean;
	isSaving: boolean;
	onSave: (data: PeerClearanceFormData) => void;
	onClose: () => void;
};

/**
 * A remote server's domain and the attributes of the security policy it is cleared for.
 */
const PeerClearanceForm = ({ isEditing, isSaving, onSave, onClose }: PeerClearanceFormProps) => {
	const { t } = useTranslation();
	const formId = useId();
	const domainId = useId();
	const { control, register, handleSubmit } = useFormContext<PeerClearanceFormData>();
	const { errors, isValid, isDirty } = useFormState({ control });
	const { fields, append, remove } = useFieldArray({ control, name: 'attributes' });

	return (
		<>
			<ContextualbarScrollableContent is='form' id={formId} onSubmit={handleSubmit(onSave)}>
				<Field>
					<FieldLabel htmlFor={domainId} required>
						{t('ABAC_Xmpp_Peer_Domain')}
					</FieldLabel>
					<FieldRow>
						<TextInput
							id={domainId}
							readOnly={isEditing}
							placeholder='xmpp.example.org'
							aria-required='true'
							aria-invalid={errors.domain ? 'true' : 'false'}
							aria-describedby={`${domainId}-hint${errors.domain ? ` ${domainId}-error` : ''}`}
							error={errors.domain?.message}
							{...register('domain', {
								required: t('Required_field', { field: t('ABAC_Xmpp_Peer_Domain') }),
								pattern: { value: /^[^\s/?#\\%@:]+$/, message: t('ABAC_Xmpp_Peer_Domain_Invalid') },
							})}
						/>
					</FieldRow>
					<FieldHint id={`${domainId}-hint`}>{t('ABAC_Xmpp_Peer_Domain_Hint')}</FieldHint>
					{errors.domain && (
						<FieldError id={`${domainId}-error`} role='alert'>
							{errors.domain.message}
						</FieldError>
					)}
				</Field>
				<RoomFormAttributeFields fields={fields} remove={remove} />
				<Button onClick={() => append({ key: '', values: [] })} disabled={fields.length >= MAX_ATTRIBUTES}>
					{t('ABAC_Add_Attribute')}
				</Button>
			</ContextualbarScrollableContent>
			<ContextualbarFooter>
				<ButtonGroup stretch>
					<Button onClick={onClose}>{t('Cancel')}</Button>
					<Button type='submit' form={formId} variant='primary' loading={isSaving} disabled={!isValid || !isDirty}>
						{t('Save')}
					</Button>
				</ButtonGroup>
			</ContextualbarFooter>
		</>
	);
};

export default PeerClearanceForm;
