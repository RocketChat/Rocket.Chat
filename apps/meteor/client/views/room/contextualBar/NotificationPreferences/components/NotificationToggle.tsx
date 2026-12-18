import { Field, FieldLabel, FieldDescription, ToggleSwitch, FieldRow } from '@rocket.chat/fuselage';
import type { ComponentProps } from 'react';
import { memo, useId } from 'react';

export type NotificationToggleProps = {
	label: string;
	description?: string;
	onChange: (e: unknown) => void;
} & ComponentProps<typeof ToggleSwitch>;

const NotificationToggle = ({ label, description, onChange, ...props }: NotificationToggleProps) => {
	const fieldId = useId();
	const shownDescription = props.checked ? description : undefined;

	return (
		<Field>
			<FieldRow>
				<FieldLabel htmlFor={fieldId}>{label}</FieldLabel>
				<ToggleSwitch
					id={fieldId}
					aria-describedby={shownDescription ? `${fieldId}-hint` : undefined}
					onChange={onChange}
					{...props}
				/>
			</FieldRow>
			{shownDescription && <FieldDescription id={`${fieldId}-hint`}>{shownDescription}</FieldDescription>}
		</Field>
	);
};

export default memo(NotificationToggle);
