import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import CreateDirectMessage from './CreateDirectMessage';

const goToRoom = jest.fn();
jest.mock('../../../views/room/hooks/useGoToRoom', () => ({ useGoToRoom: () => goToRoom }));
jest.mock('../../../../lib/i18n', () => ({ t: (key: string) => key }));

const alice = { _id: 'u2', username: 'alice', name: 'Alice' };

const renderDialog = (createDirectMessage: () => unknown) => {
	const onClose = jest.fn();
	render(<CreateDirectMessage onClose={onClose} />, {
		wrapper: mockAppRoot()
			.withSetting('DirectMesssage_maxUsers', 8)
			.withEndpoint('GET', '/v1/users.autocomplete', () => ({ items: [alice], count: 1, offset: 0, total: 1, success: true }) as any)
			.withEndpoint('POST', '/v1/dm.create', createDirectMessage as any)
			.build(),
	});
	return { onClose };
};

const pickAliceAndCreate = async () => {
	await userEvent.type(screen.getByRole('combobox'), 'alice');
	await userEvent.click(await screen.findByRole('option', { name: /alice/i }, { timeout: 3000 }));
	await userEvent.click(screen.getByRole('button', { name: 'Create' }));
};

describe('CreateDirectMessage', () => {
	beforeEach(() => {
		jest.clearAllMocks();
	});

	it('opens the new direct message and closes when it is created', async () => {
		const { onClose } = renderDialog(() => ({ room: { rid: 'rid1' } }));

		await pickAliceAndCreate();

		expect(goToRoom).toHaveBeenCalledWith('rid1');
		expect(onClose).toHaveBeenCalled();
	});

	it('stays open with the reason under the users field and the users still picked when the direct message is refused', async () => {
		const { onClose } = renderDialog(() => {
			throw Object.assign(new Error('error-federation-user-not-found'), {
				error: 'error-federation-user-not-found',
				reason: "@zed:remote.org couldn't be found on their server.",
			});
		});

		await pickAliceAndCreate();

		expect(await screen.findByText("@zed:remote.org couldn't be found on their server.")).toBeInTheDocument();
		expect(onClose).not.toHaveBeenCalled();
		expect(goToRoom).not.toHaveBeenCalled();
		expect(screen.getByRole('button', { name: /alice/i })).toBeInTheDocument();
	});

	it('creates the direct message when it is tried again after a refusal', async () => {
		const createDirectMessage = jest
			.fn()
			.mockImplementationOnce(() => {
				throw Object.assign(new Error('error-federation-connection-failed'), { reason: 'remote.org could not be reached.' });
			})
			.mockImplementationOnce(() => ({ room: { rid: 'rid1' } }));
		const { onClose } = renderDialog(createDirectMessage);

		await pickAliceAndCreate();
		expect(await screen.findByText('remote.org could not be reached.')).toBeInTheDocument();
		await userEvent.click(screen.getByRole('button', { name: 'Create' }));

		expect(goToRoom).toHaveBeenCalledWith('rid1');
		expect(onClose).toHaveBeenCalled();
	});
});
