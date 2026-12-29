import { Box } from '@rocket.chat/fuselage';
import { GenericModal } from '@rocket.chat/ui-client';
import { useForm, Controller, useFormState, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import type { ComposerEditor } from '../../../../../../../lib/chats/ChatAPI';
import { dateToISOString, generateTimestampMarkup } from '../../../../../../../lib/utils/timestamp/conversion';
import type { TimezoneKey, TimestampFormat } from '../../../../../../../lib/utils/timestamp/types';
import DatePicker from './DatePicker';
import FormatSelector from './FormatSelector';
import Preview from './Preview';
import TimePicker from './TimePicker';
import TimezoneSelector from './TimezoneSelector';

type TimestampForm = {
	date: Date;
	format: TimestampFormat;
	timezone: TimezoneKey;
};

type TimestampPickerProps = {
	onClose: () => void;
	composer?: ComposerEditor;
};

export const TimestampPickerModal = ({ onClose, composer }: TimestampPickerProps) => {
	const { t } = useTranslation();
	const { control, handleSubmit } = useForm<TimestampForm>({
		defaultValues: {
			date: new Date(),
			format: 'f',
			timezone: 'local',
		},
		mode: 'onChange',
	});
	const { isValid } = useFormState({ control });

	const currentDate = useWatch({ control, name: 'date' });
	const currentFormat = useWatch({ control, name: 'format' });
	const currentTimezone = useWatch({ control, name: 'timezone' });

	const onSubmit = (data: TimestampForm) => {
		const timestamp = dateToISOString(data.date, data.timezone);
		const markup = generateTimestampMarkup(timestamp, data.format);
		if (composer) {
			composer.insertText(markup);
		}
		onClose();
	};

	return (
		<GenericModal
			variant='warning'
			icon={null}
			title={t('Insert_timestamp')}
			onConfirm={handleSubmit(onSubmit)}
			onCancel={onClose}
			onClose={onClose}
			confirmText={t('Add')}
			confirmDisabled={!isValid}
		>
			<Box display='flex' flexDirection='column'>
				<Preview date={currentDate} format={currentFormat} timezone={currentTimezone} />
				<Controller name='date' control={control} render={({ field }) => <DatePicker {...field} />} />
				<Controller name='date' control={control} render={({ field }) => <TimePicker {...field} />} />
				<Controller name='format' control={control} render={({ field }) => <FormatSelector {...field} />} />
				<Controller name='timezone' control={control} render={({ field }) => <TimezoneSelector {...field} />} />
			</Box>
		</GenericModal>
	);
};
