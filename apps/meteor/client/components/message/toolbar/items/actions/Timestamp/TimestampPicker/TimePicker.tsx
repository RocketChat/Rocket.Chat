import { Box, Field, FieldLabel, FieldRow, InputBox } from '@rocket.chat/fuselage';
import { format } from 'date-fns/format';
import type { ChangeEvent } from 'react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

export type TimePickerProps = {
	'value': Date;
	'onChange': (date: Date) => void;
	'aria-describedby'?: string;
	'aria-invalid'?: boolean;
};

const TimePicker = ({ value, onChange, 'aria-describedby': ariaDescribedBy, 'aria-invalid': ariaInvalid }: TimePickerProps) => {
	const { t } = useTranslation();
	const fieldId = useId();

	const handleTimeChange = (e: ChangeEvent<HTMLInputElement>) => {
		const newDate = new Date(value);
		const [hours, minutes] = e.target.value.split(':').map(Number);
		newDate.setHours(hours, minutes, 0, 0);
		onChange(newDate);
	};

	const timeValue = value && !isNaN(value.getTime()) ? format(value, 'HH:mm') : '';

	return (
		<Box marginBlock='x16'>
			<Field>
				<FieldLabel htmlFor={fieldId}>{t('Time')}</FieldLabel>
				<FieldRow>
					<InputBox
						id={fieldId}
						type='time'
						value={timeValue}
						onChange={handleTimeChange}
						aria-describedby={ariaDescribedBy}
						aria-invalid={ariaInvalid}
					/>
				</FieldRow>
			</Field>
		</Box>
	);
};

export default TimePicker;
