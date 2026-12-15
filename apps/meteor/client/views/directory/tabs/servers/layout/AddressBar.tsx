import { Box, Button, TextInput } from '@rocket.chat/fuselage';
import type { KeyboardEvent } from 'react';

import { FilterBar } from '../../../../../components/FilterBar';

export type AddressBarProps = {
	/** Names the field for assistive technology; the placeholder shows an example address */
	label: string;
	placeholder: string;
	value: string;
	onChange: (value: string) => void;
	submitLabel: string;
	onSubmit: (value: string) => void;
	loading?: boolean;
};

/**
 * The row above a list where the user types the address of something on another server and acts on it, with the button
 * or the Enter key.
 */
const AddressBar = ({ label, placeholder, value, onChange, submitLabel, onSubmit, loading = false }: AddressBarProps) => {
	const address = value.trim();
	const submit = () => {
		if (address && !loading) {
			onSubmit(address);
		}
	};
	const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
		if (event.key === 'Enter') {
			event.preventDefault();
			submit();
		}
	};

	return (
		<FilterBar>
			<Box display='flex' flexGrow={999} flexShrink={1} flexBasis='x280' minWidth='x280'>
				<TextInput
					aria-label={label}
					placeholder={placeholder}
					value={value}
					onChange={(event) => onChange((event.target as HTMLInputElement).value)}
					onKeyDown={onKeyDown}
					autoComplete='off'
					spellCheck={false}
				/>
			</Box>
			<Button variant='secondary' disabled={!address} loading={loading} onClick={submit}>
				{submitLabel}
			</Button>
		</FilterBar>
	);
};

export default AddressBar;
