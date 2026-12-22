import { Field, FieldGroup, FieldLabel, FieldRow, TextInput } from '@rocket.chat/fuselage';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { GenericModal } from '@rocket.chat/ui-client';
import { useToastMessageDispatch, useEndpoint } from '@rocket.chat/ui-contexts';
import type { ChangeEvent } from 'react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

export type RemoveDepartmentModalProps = {
	_id: string;
	name: string;
	reset: () => void;
	onClose: () => void;
};

const RemoveDepartmentModal = ({ _id = '', name, reset, onClose }: RemoveDepartmentModalProps) => {
	const { t } = useTranslation();
	const [text, setText] = useState('');
	const confirmationFieldId = useId();

	const removeDepartment = useEndpoint('DELETE', '/v1/livechat/department/:_id', { _id });
	const dispatchToast = useToastMessageDispatch();

	const onSubmit = useStableCallback(async () => {
		try {
			await removeDepartment();
			dispatchToast({ type: 'success', message: t('Department_removed') });
			reset();
			onClose();
		} catch (error) {
			dispatchToast({ type: 'error', message: error });
		}
	});

	return (
		<GenericModal
			onSubmit={onSubmit}
			onCancel={onClose}
			confirmText={t('Delete')}
			title={t('Delete_Department?')}
			onClose={onClose}
			variant='danger'
			confirmDisabled={text !== name}
		>
			<FieldGroup>
				<Field>
					<FieldLabel htmlFor={confirmationFieldId}>{t('Are_you_sure_delete_department')}</FieldLabel>
					<FieldRow>
						<TextInput
							id={confirmationFieldId}
							value={text}
							name='confirmDepartmentName'
							onChange={(event: ChangeEvent<HTMLInputElement>) => setText(event.currentTarget.value)}
						/>
					</FieldRow>
				</Field>
			</FieldGroup>
		</GenericModal>
	);
};

export default RemoveDepartmentModal;
