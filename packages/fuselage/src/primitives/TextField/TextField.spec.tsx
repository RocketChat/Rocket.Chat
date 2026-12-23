import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';

import { TextField } from '.';
import { render } from '../../testing';
import type { Handle } from '../../types/Attributes.contract';
import { styled } from '../styled';

const Field = styled(TextField, { fontSize: 14, variants: { tone: { hint: { color: 'rcx-font-hint' } } } });

describe('TextField', () => {
	it('is a field on its own', async () => {
		render(<TextField type='email' placeholder='user@example.com' defaultValue='ada' aria-label='Email' testID='email' />);

		const field = screen.getByRole('textbox', { name: 'Email' });
		expect(field).toBe(screen.getByTestId('email'));
		expect(field).toHaveAttribute('type', 'email');
		expect(field).toHaveAttribute('placeholder', 'user@example.com');

		await userEvent.type(field, '@example.com');
		expect(field).toHaveValue('ada@example.com');
	});

	it.each([
		['disabled', { disabled: true }],
		['read only', { readOnly: true }],
	])('keeps its value when it is %s', async (_state, props) => {
		render(<TextField defaultValue='Ada' aria-label='Name' {...props} />);

		const field = screen.getByRole('textbox', { name: 'Name' });
		await userEvent.type(field, ' Lovelace');

		expect(field).toHaveValue('Ada');
	});

	it('hands out a way to focus it', () => {
		const ref = createRef<Handle>();
		render(<TextField ref={ref} aria-label='Name' />);

		ref.current?.focus();

		expect(screen.getByRole('textbox', { name: 'Name' })).toHaveFocus();
	});

	it('keeps the attributes and the events of the element its frame renders', async () => {
		const onChange = jest.fn();
		render(<Field tone='hint' render={<textarea aria-label='Bio' rows={3} onChange={(event) => onChange(event.target.value)} />} />);

		const field = screen.getByRole('textbox', { name: 'Bio' });
		await userEvent.type(field, 'A');

		expect(field.tagName).toBe('TEXTAREA');
		expect(field).toHaveAttribute('rows', '3');
		expect(onChange).toHaveBeenCalledWith('A');
	});

	it('has no children, and leaves the change event to its element', () => {
		// @ts-expect-error a field shows its value, not children
		const withChildren = <TextField>Ada</TextField>;
		// @ts-expect-error a DOM event is of the element the frame renders
		const withDomEvent = <TextField onChange={() => undefined} />;

		expect([withChildren, withDomEvent]).toHaveLength(2);
	});
});
