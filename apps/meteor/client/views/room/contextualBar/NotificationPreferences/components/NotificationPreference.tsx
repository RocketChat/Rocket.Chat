import type { SelectOption } from '@rocket.chat/fuselage';
import { Field, FieldError, FieldHint, FieldLabel, FieldRow, Select, Stack } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';
import { useId } from 'react';

export type NotificationPreferenceProps = {
	label: string;
	hint?: string;
	error?: string;
	options: SelectOption[];
	onChange: (value: unknown) => void;
	optionValue: string;
	disabled?: boolean;
	children?: ReactNode;
};

const NotificationPreference = ({ label, hint, error, options, onChange, optionValue, disabled, children }: NotificationPreferenceProps) => {
	const selectId = useId();
	const hintId = `${selectId}-hint`;
	const errorId = `${selectId}-error`;
	const describedBy = [error && errorId, hint && hintId].filter(Boolean).join(' ') || undefined;

	return (
		<Field>
			<FieldLabel htmlFor={selectId}>{label}</FieldLabel>
			<FieldRow>
				<Stack direction='row' grow align='center' gap={children ? 'x4' : undefined}>
					<Select
						id={selectId}
						onChange={onChange}
						options={options}
						value={optionValue}
						disabled={disabled}
						aria-describedby={describedBy}
					/>
					{children}
				</Stack>
			</FieldRow>
			{error && <FieldError id={errorId}>{error}</FieldError>}
			{hint && <FieldHint id={hintId}>{hint}</FieldHint>}
		</Field>
	);
};

export default NotificationPreference;
