import { Button, ButtonGroup } from '@rocket.chat/fuselage';
import { Field, FieldError, FieldGroup, FieldHint, FieldLabel, FieldRow, TextAreaInput, TextInput } from '@rocket.chat/fuselage-forms';
import { ContextualbarFooter, ContextualbarScrollableContent } from '@rocket.chat/ui-client';
import { useId } from 'react';
import { Controller, useFieldArray, useFormContext, useFormState } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import XmppFormFieldEditor from './XmppFormFieldEditor';
import type { XmppFormEditorValue } from './lib/formEditorValue';
import { emptyFieldEditorValue } from './lib/formEditorValue';
import RoomAutoComplete from '../../../components/RoomAutoComplete';

const SLUG = /^[a-z0-9][a-z0-9-]{0,62}$/;
const MAX_FIELDS = 50;

export type XmppFormEditorProps = {
	/** How the form being edited is published; absent for a new form, whose node name can still be chosen */
	published?: { node?: string; version: number; roomName?: string };
	isSaving: boolean;
	onSave: (value: XmppFormEditorValue) => void;
	onClose: () => void;
};

/**
 * A form's title, node name, instructions and room, and the fields it asks for, in order.
 */
const XmppFormEditor = ({ published, isSaving, onSave, onClose }: XmppFormEditorProps) => {
	const { t } = useTranslation();
	const formId = useId();
	const { control, register, handleSubmit } = useFormContext<XmppFormEditorValue>();
	const { errors, isValid, isDirty } = useFormState({ control });
	const { fields, append, remove, move } = useFieldArray({ control, name: 'fields' });

	return (
		<>
			<ContextualbarScrollableContent is='form' id={formId} onSubmit={handleSubmit(onSave)}>
				<FieldGroup>
					<Field>
						<FieldLabel required>{t('XMPP_Form_Title')}</FieldLabel>
						<FieldRow>
							<TextInput
								aria-required='true'
								error={errors.title?.message}
								{...register('title', {
									required: t('Required_field', { field: t('XMPP_Form_Title') }),
									maxLength: { value: 100, message: t('XMPP_Form_Too_Long', { max: 100 }) },
								})}
							/>
						</FieldRow>
						{errors.title && <FieldError>{errors.title.message}</FieldError>}
					</Field>
					<Field>
						<FieldLabel required>{t('XMPP_Form_Node_Name')}</FieldLabel>
						<FieldRow>
							<TextInput
								readOnly={!!published}
								aria-required='true'
								placeholder='sitrep'
								error={errors.slug?.message}
								{...register('slug', {
									required: t('Required_field', { field: t('XMPP_Form_Node_Name') }),
									pattern: { value: SLUG, message: t('error-xmpp-form-invalid-slug') },
								})}
							/>
						</FieldRow>
						<FieldHint>
							{published?.node
								? t('XMPP_Form_Node_Name_Published', { node: published.node, version: published.version })
								: t('XMPP_Form_Node_Name_Hint')}
						</FieldHint>
						{errors.slug && <FieldError>{errors.slug.message}</FieldError>}
					</Field>
					<Field>
						<FieldLabel>{t('XMPP_Form_Instructions')}</FieldLabel>
						<FieldRow>
							<TextAreaInput
								rows={3}
								error={errors.description?.message}
								{...register('description', { maxLength: { value: 1000, message: t('XMPP_Form_Too_Long', { max: 1000 }) } })}
							/>
						</FieldRow>
						{errors.description && <FieldError>{errors.description.message}</FieldError>}
					</Field>
					<Field>
						<FieldLabel required>{t('XMPP_Form_Room')}</FieldLabel>
						<FieldRow>
							<Controller
								control={control}
								name='rid'
								rules={{ required: t('Required_field', { field: t('XMPP_Form_Room') }) }}
								render={({ field }) => (
									<RoomAutoComplete
										scope='admin'
										value={field.value}
										onChange={(value: unknown) => field.onChange(typeof value === 'string' ? value : '')}
									/>
								)}
							/>
						</FieldRow>
						<FieldHint>
							{published?.roomName ? t('XMPP_Form_Room_Current', { room: published.roomName }) : t('XMPP_Form_Room_Hint')}
						</FieldHint>
						{errors.rid && <FieldError>{errors.rid.message}</FieldError>}
					</Field>
					{fields.map((field, index) => (
						<XmppFormFieldEditor key={field.id} index={index} count={fields.length} onMove={move} onRemove={remove} />
					))}
				</FieldGroup>
				<Button onClick={() => append(emptyFieldEditorValue())} disabled={fields.length >= MAX_FIELDS}>
					{t('XMPP_Form_Field_Add')}
				</Button>
			</ContextualbarScrollableContent>
			<ContextualbarFooter>
				<ButtonGroup stretch>
					<Button onClick={onClose}>{t('Cancel')}</Button>
					<Button type='submit' form={formId} variant='primary' loading={isSaving} disabled={!isValid || !isDirty}>
						{published ? t('XMPP_Form_Save_Version') : t('XMPP_Form_Publish')}
					</Button>
				</ButtonGroup>
			</ContextualbarFooter>
		</>
	);
};

export default XmppFormEditor;
