import { Box, Field, FieldLabel, FieldRow, InputBox } from '@rocket.chat/fuselage';
import { format } from 'date-fns/format';
import type { ChangeEvent, Ref } from 'react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

export type DatePickerProps = {
	'value': Date;
	'onChange': (date: Date) => void;
	'ref'?: Ref<HTMLInputElement>;
	'aria-describedby'?: string;
	'aria-invalid'?: boolean;
};

const DatePicker = ({ value, onChange, ref, 'aria-describedby': ariaDescribedBy, 'aria-invalid': ariaInvalid }: DatePickerProps) => {
	const { t } = useTranslation();
	const fieldId = useId();

	const handleDateChange = (e: ChangeEvent<HTMLInputElement>) => {
		const [year, month, day] = e.target.value.split('-').map(Number);
		const newDate = new Date(value);
		newDate.setFullYear(year, month - 1, day);
		onChange(newDate);
	};

	const dateValue = value && !isNaN(value.getTime()) ? format(value, 'yyyy-MM-dd') : '';

	return (
		<Box marginBlock='x16'>
			<Field>
				<FieldLabel htmlFor={fieldId}>{t('Date')}</FieldLabel>
				<FieldRow>
					<InputBox
						ref={ref}
						id={fieldId}
						type='date'
						value={dateValue}
						onChange={handleDateChange}
						aria-describedby={ariaDescribedBy}
						aria-invalid={ariaInvalid}
					/>
				</FieldRow>
			</Field>
		</Box>
	);
};

export default DatePicker;
