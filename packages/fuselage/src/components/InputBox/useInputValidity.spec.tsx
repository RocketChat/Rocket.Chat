import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import { useInputValidity } from './useInputValidity.js';

const Field = ({
	error,
	swapped = false,
	onAttach,
}: {
	error?: string;
	swapped?: boolean;
	onAttach?: (input: HTMLInputElement) => void;
}) => {
	const [validity, ref] = useInputValidity(error);
	const attach = (input: HTMLInputElement | null) => {
		if (input) onAttach?.(input);
		return ref(input as HTMLInputElement);
	};

	return (
		<div data-testid='state' data-invalid={validity.invalid} data-disabled={validity.disabled}>
			{swapped ? (
				<input key='after' aria-label='field' required ref={attach} />
			) : (
				<input key='before' aria-label='field' required ref={attach} />
			)}
		</div>
	);
};

const state = () => screen.getByTestId('state');

it('should follow the field that replaces the one it was on', async () => {
	const { rerender } = render(<Field />);
	expect(state()).toHaveAttribute('data-invalid', 'true');

	rerender(<Field swapped />);
	await userEvent.type(screen.getByRole('textbox'), 'typed');

	expect(state()).toHaveAttribute('data-invalid', 'false');
});

it('should keep the error on the field that replaces the one it was on', async () => {
	const { rerender } = render(<Field error='Taken' />);
	rerender(<Field error='Taken' swapped />);
	await userEvent.type(screen.getByRole('textbox'), 'typed');

	expect(screen.getByRole('textbox')).toBeInvalid();
	expect(state()).toHaveAttribute('data-invalid', 'true');
});

it('should follow a fieldset around the field that is disabled and enabled without a render', async () => {
	render(
		<fieldset data-testid='fieldset'>
			<Field />
		</fieldset>,
	);
	const fieldset = screen.getByTestId('fieldset') as HTMLFieldSetElement;

	fieldset.disabled = true;
	await waitFor(() => expect(state()).toHaveAttribute('data-disabled', 'true'));

	fieldset.disabled = false;
	await waitFor(() => expect(state()).toHaveAttribute('data-disabled', 'false'));
});

it('should leave alone a validity message it did not set', async () => {
	render(<Field onAttach={(input) => input.setCustomValidity('Rejected')} />);
	await userEvent.type(screen.getByRole('textbox'), 'typed');

	expect(screen.getByRole('textbox')).toBeInvalid();
});

it('should clear its own message once the error is gone', async () => {
	const { rerender } = render(<Field error='Taken' />);
	await userEvent.type(screen.getByRole('textbox'), 'typed');
	expect(screen.getByRole('textbox')).toBeInvalid();

	rerender(<Field />);

	expect(screen.getByRole('textbox')).toBeValid();
	expect(state()).toHaveAttribute('data-invalid', 'false');
});

it('should keep a message set by someone else after its own once the error is gone', async () => {
	const { rerender } = render(<Field error='Taken' />);
	await userEvent.type(screen.getByRole('textbox'), 'typed');
	screen.getByRole<HTMLInputElement>('textbox').setCustomValidity('Rejected');

	rerender(<Field />);

	expect(screen.getByRole('textbox')).toBeInvalid();
});

it('should clear its own message once the field is enabled when the error went away while it was disabled', async () => {
	const { rerender } = render(
		<fieldset data-testid='fieldset'>
			<Field error='Taken' />
		</fieldset>,
	);
	await userEvent.type(screen.getByRole('textbox'), 'typed');
	const fieldset = screen.getByTestId('fieldset') as HTMLFieldSetElement;

	fieldset.disabled = true;
	rerender(
		<fieldset data-testid='fieldset'>
			<Field />
		</fieldset>,
	);
	fieldset.disabled = false;

	await waitFor(() => expect(state()).toHaveAttribute('data-invalid', 'false'));
	expect(screen.getByRole('textbox')).toBeValid();
});

it('should keep a message set by someone else while the field was disabled', async () => {
	const { rerender } = render(
		<fieldset data-testid='fieldset'>
			<Field error='Taken' />
		</fieldset>,
	);
	await userEvent.type(screen.getByRole('textbox'), 'typed');
	const fieldset = screen.getByTestId('fieldset') as HTMLFieldSetElement;

	fieldset.disabled = true;
	screen.getByRole<HTMLInputElement>('textbox').setCustomValidity('Rejected');
	rerender(
		<fieldset data-testid='fieldset'>
			<Field />
		</fieldset>,
	);
	fieldset.disabled = false;

	await waitFor(() => expect(state()).toHaveAttribute('data-disabled', 'false'));
	expect(screen.getByRole('textbox')).toBeInvalid();
});
