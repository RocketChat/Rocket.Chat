import { Field, FieldError, FieldHint, FieldLabel, FieldRow, PasswordInput } from '@rocket.chat/fuselage';
import { useId, type FormEvent, type KeyboardEvent, type ReactNode, type Ref } from 'react';

export type SecretFieldProps = {
	'label'?: string;
	'placeholder'?: string;
	'name'?: string;
	'value': string;
	'onChange': (event: FormEvent<HTMLInputElement>) => void;
	'onBlur'?: () => void;
	'onKeyDown'?: (event: KeyboardEvent<HTMLInputElement>) => void;
	'ref'?: Ref<HTMLInputElement>;
	'required'?: boolean;
	'autoComplete'?: 'off';
	'error'?: string;
	'hint'?: string;
	'data-testid'?: string;
	/** What the user can do besides typing the secret. */
	'children'?: ReactNode;
};

/** Where the user types the password or the key that unlocks their encrypted messages. */
const SecretField = ({
	label,
	placeholder,
	name,
	value,
	onChange,
	onBlur,
	onKeyDown,
	ref,
	required,
	autoComplete,
	error,
	hint,
	'data-testid': testId,
	children,
}: SecretFieldProps) => {
	const id = useId();
	const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');

	return (
		<Field>
			{label && <FieldLabel htmlFor={id}>{label}</FieldLabel>}
			<FieldRow>
				<PasswordInput
					id={id}
					ref={ref}
					data-testid={testId}
					name={name}
					value={value}
					onChange={onChange}
					onBlur={onBlur}
					onKeyDown={onKeyDown}
					placeholder={placeholder}
					autoComplete={autoComplete}
					spellCheck={false}
					error={error}
					aria-required={required}
					aria-invalid={Boolean(error)}
					aria-describedby={describedBy || undefined}
				/>
			</FieldRow>
			{hint && <FieldHint id={`${id}-hint`}>{hint}</FieldHint>}
			{error && (
				<FieldError id={`${id}-error`} role='alert'>
					{error}
				</FieldError>
			)}
			{children}
		</Field>
	);
};

export default SecretField;
