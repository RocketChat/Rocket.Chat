import { Button, ButtonGroup } from '@rocket.chat/fuselage';
import {
	ContextualbarHeader,
	ContextualbarIcon,
	ContextualbarTitle,
	ContextualbarClose,
	ContextualbarScrollableContent,
	ContextualbarFooter,
	ContextualbarDialog,
} from '@rocket.chat/ui-client';
import { useFormContext, useFormState } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import type { NotificationPreferencesFormProps } from './NotificationPreferencesForm';
import NotificationPreferencesForm from './NotificationPreferencesForm';

export type NotificationPreferencesProps = {
	handleClose: () => void;
	handleSave: () => void;
} & NotificationPreferencesFormProps;

const NotificationPreferences = ({ handleClose, handleSave, ...formProps }: NotificationPreferencesProps) => {
	const { t } = useTranslation();
	const { reset, control } = useFormContext();
	const { isDirty, isSubmitting } = useFormState({ control });

	return (
		<ContextualbarDialog>
			<ContextualbarHeader>
				<ContextualbarIcon name='bell' />
				<ContextualbarTitle>{t('Notifications_Preferences')}</ContextualbarTitle>
				<ContextualbarClose onClick={handleClose} />
			</ContextualbarHeader>
			<ContextualbarScrollableContent>
				<NotificationPreferencesForm {...formProps} />
			</ContextualbarScrollableContent>
			<ContextualbarFooter>
				<ButtonGroup stretch>
					<Button type='reset' disabled={!isDirty || isSubmitting} onClick={() => reset()}>
						{t('Reset')}
					</Button>
					<Button variant='primary' disabled={!isDirty} loading={isSubmitting} onClick={handleSave}>
						{t('Save')}
					</Button>
				</ButtonGroup>
			</ContextualbarFooter>
		</ContextualbarDialog>
	);
};

export default NotificationPreferences;
