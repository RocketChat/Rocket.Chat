import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

import AddressBar from './AddressBar';

const Harness = ({ onSubmit }: { onSubmit: (value: string) => void }) => {
	const [value, setValue] = useState('');
	return (
		<AddressBar
			label='Room address'
			placeholder='room@conference.example'
			value={value}
			onChange={setValue}
			submitLabel='Join'
			onSubmit={onSubmit}
		/>
	);
};

describe('AddressBar (fmn-spiral-6 remote-rooms R8)', () => {
	it('R8: submits the trimmed address with the Enter key or the button, and not while empty', async () => {
		const onSubmit = jest.fn();
		render(<Harness onSubmit={onSubmit} />, { wrapper: mockAppRoot().build() });

		const field = screen.getByRole('textbox', { name: 'Room address' });
		expect(screen.getByRole('button', { name: 'Join' })).toBeDisabled();

		await userEvent.type(field, '  ops@conference.remote.tld {Enter}');
		expect(onSubmit).toHaveBeenLastCalledWith('ops@conference.remote.tld');

		await userEvent.click(screen.getByRole('button', { name: 'Join' }));
		expect(onSubmit).toHaveBeenCalledTimes(2);
	});
});
