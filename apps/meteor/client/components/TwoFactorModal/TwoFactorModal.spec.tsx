import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import TwoFactorModal, { Method } from './TwoFactorModal';

const wrapper = mockAppRoot()
	.withTranslations('en', 'core', {
		Verify: 'Verify',
		Password: 'Password',
		Enter_code_here: 'Code',
		Invalid_two_factor_code: 'Wrong code',
		Invalid_password: 'Wrong password',
	})
	.build();

const methods = [
	{ method: Method.TOTP, field: 'Code', error: 'Wrong code' },
	{ method: Method.EMAIL, field: 'Code', error: 'Wrong code' },
	{ method: Method.PASSWORD, field: 'Password', error: 'Wrong password' },
] as const;

const submitWrongCode = async (method: Method, field: string) => {
	const onConfirm = jest.fn().mockRejectedValue(new Error('invalid'));
	const onClose = jest.fn();
	render(
		method === Method.EMAIL ? (
			<TwoFactorModal method={method} emailOrUsername='john' onConfirm={onConfirm} onClose={onClose} />
		) : (
			<TwoFactorModal method={method} onConfirm={onConfirm} onClose={onClose} />
		),
		{ wrapper },
	);

	await userEvent.type(screen.getByPlaceholderText(field), '123456');
	await userEvent.click(screen.getByRole('button', { name: 'Verify' }));

	return { onConfirm, onClose };
};

describe('TwoFactorModal', () => {
	it.each(methods)(
		'should keep the $method prompt open with an error and an empty field after a wrong code',
		async ({ method, field, error }) => {
			const { onConfirm, onClose } = await submitWrongCode(method, field);

			expect(onConfirm).toHaveBeenCalledWith('123456', method);
			expect(onClose).not.toHaveBeenCalled();
			expect(await screen.findByText(error)).toBeInTheDocument();
			expect(screen.getByPlaceholderText(field)).toHaveValue('');
		},
	);

	it.each([
		{ method: Method.EMAIL, pasted: '123-456' },
		{ method: Method.EMAIL, pasted: '123 456' },
		{ method: Method.TOTP, pasted: '123–456' },
		{ method: Method.TOTP, pasted: '123 456' },
	])('should strip separators when pasting "$pasted" in the $method modal', async ({ method, pasted }) => {
		const onConfirm = jest.fn().mockResolvedValue(undefined);
		render(
			method === Method.EMAIL ? (
				<TwoFactorModal method={method} emailOrUsername='john' onConfirm={onConfirm} onClose={jest.fn()} />
			) : (
				<TwoFactorModal method={method} onConfirm={onConfirm} onClose={jest.fn()} />
			),
			{ wrapper },
		);

		const input = screen.getByPlaceholderText('Code');
		await userEvent.click(input);
		await userEvent.paste(pasted);

		expect(input).toHaveValue('123456');

		await userEvent.click(screen.getByRole('button', { name: 'Verify' }));
		expect(onConfirm).toHaveBeenCalledWith('123456', method);
	});

	it.each([Method.EMAIL, Method.TOTP])('should clear an existing error when pasting a hyphenated code in the %s modal', async (method) => {
		render(
			method === Method.EMAIL ? (
				<TwoFactorModal method={method} emailOrUsername='john' invalidAttempt onConfirm={jest.fn()} onClose={jest.fn()} />
			) : (
				<TwoFactorModal method={method} invalidAttempt onConfirm={jest.fn()} onClose={jest.fn()} />
			),
			{ wrapper },
		);

		expect(await screen.findByText('Wrong code')).toBeInTheDocument();

		const input = screen.getByPlaceholderText('Code');
		await userEvent.click(input);
		await userEvent.paste('12-34-56');

		expect(input).toHaveValue('123456');
		expect(screen.queryByText('Wrong code')).not.toBeInTheDocument();
	});

	it('should restore the caret after pasting sanitized text in the middle of the input', async () => {
		render(<TwoFactorModal method={Method.EMAIL} emailOrUsername='john' onConfirm={jest.fn()} onClose={jest.fn()} />, { wrapper });

		const input = screen.getByPlaceholderText<HTMLInputElement>('Code');
		await userEvent.type(input, '1256');
		input.setSelectionRange(2, 2);

		const frames: FrameRequestCallback[] = [];
		const rafSpy = jest.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
			frames.push(cb);
			return frames.length;
		});

		try {
			await userEvent.paste('3-');
			expect(input).toHaveValue('12356');
			expect(frames).toHaveLength(1);

			frames.forEach((cb) => cb(0));
			await userEvent.keyboard('4');

			expect(input).toHaveValue('123456');
		} finally {
			rafSpy.mockRestore();
		}
	});

	it('should keep a user-moved caret instead of overwriting it after a sanitized paste', async () => {
		render(<TwoFactorModal method={Method.EMAIL} emailOrUsername='john' onConfirm={jest.fn()} onClose={jest.fn()} />, { wrapper });

		const input = screen.getByPlaceholderText<HTMLInputElement>('Code');
		await userEvent.type(input, '1256');
		input.setSelectionRange(2, 2);

		const frames: FrameRequestCallback[] = [];
		const rafSpy = jest.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
			frames.push(cb);
			return frames.length;
		});

		try {
			await userEvent.paste('3-');
			expect(input).toHaveValue('12356');
			expect(frames).toHaveLength(1);

			input.setSelectionRange(0, 0);
			frames.forEach((cb) => cb(0));
			await userEvent.keyboard('4');

			expect(input).toHaveValue('412356');
		} finally {
			rafSpy.mockRestore();
		}
	});

	it('should preserve hyphens when pasting into the password modal', async () => {
		const onConfirm = jest.fn().mockResolvedValue(undefined);
		render(<TwoFactorModal method={Method.PASSWORD} onConfirm={onConfirm} onClose={jest.fn()} />, { wrapper });

		const input = screen.getByPlaceholderText('Password');
		await userEvent.click(input);
		await userEvent.paste('my-pass-word');

		expect(input).toHaveValue('my-pass-word');

		await userEvent.click(screen.getByRole('button', { name: 'Verify' }));
		expect(onConfirm).toHaveBeenCalledWith('my-pass-word', Method.PASSWORD);
	});
});
