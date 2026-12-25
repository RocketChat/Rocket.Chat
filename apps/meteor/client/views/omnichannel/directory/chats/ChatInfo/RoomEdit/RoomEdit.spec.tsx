import type { ILivechatVisitor, IOmnichannelRoom, Serialized } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createFakeRoom, createFakeVisitor } from '../../../../../../../tests/mocks/data';
import RoomEdit from './RoomEdit';

const room = {
	...createFakeRoom({ t: 'l' }),
	topic: 'topic',
	tags: [],
	livechatData: { plan: 'gold' },
} as unknown as Serialized<IOmnichannelRoom>;
const visitor = createFakeVisitor() as unknown as Serialized<Omit<ILivechatVisitor, 'token'>>;

const saveInfo = jest.fn();

const appRoot = () =>
	mockAppRoot()
		.withJohnDoe()
		.withEndpoint('POST', '/v1/livechat/room.saveInfo', saveInfo)
		.withEndpoint('GET', '/v1/livechat/custom-fields', () => ({
			customFields: [{ _id: 'plan', label: 'Plan', scope: 'room', visibility: 'visible', type: 'input', required: true } as any],
			count: 1,
			offset: 0,
			total: 1,
		}))
		.withPermission('view-livechat-room-customfields');

beforeEach(() => {
	saveInfo.mockReset();
});

it('should show the custom fields as disabled and leave them out of the save when the user can only view them', async () => {
	render(<RoomEdit room={room} visitor={visitor} onClose={jest.fn()} />, { wrapper: appRoot().build() });

	const customField = await screen.findByRole('textbox', { name: 'Plan' });
	expect(customField).toBeDisabled();
	expect(customField).toHaveValue('gold');
	expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

	await userEvent.type(screen.getByRole('textbox', { name: 'Topic' }), ' changed');
	await userEvent.click(screen.getByRole('button', { name: 'Save' }));

	await waitFor(() => expect(saveInfo).toHaveBeenCalled());
	expect(saveInfo.mock.calls[0][0].roomData).toMatchObject({ topic: 'topic changed' });
	expect(saveInfo.mock.calls[0][0].roomData).not.toHaveProperty('livechatData');
});

it('should save the custom fields when the user can edit them', async () => {
	render(<RoomEdit room={room} visitor={visitor} onClose={jest.fn()} />, {
		wrapper: appRoot().withPermission('edit-livechat-room-customfields').build(),
	});

	const customField = await screen.findByRole('textbox', { name: 'Plan' });
	await userEvent.clear(customField);
	await userEvent.type(customField, 'silver');
	await userEvent.click(screen.getByRole('button', { name: 'Save' }));

	await waitFor(() => expect(saveInfo).toHaveBeenCalled());
	expect(saveInfo.mock.calls[0][0].roomData).toMatchObject({ livechatData: { plan: 'silver' } });
});
