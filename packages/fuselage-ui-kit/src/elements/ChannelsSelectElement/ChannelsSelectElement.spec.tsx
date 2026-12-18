import { RoomType } from '@rocket.chat/apps-engine/definition/rooms/index.js';
import { MockedServerContext } from '@rocket.chat/mock-providers';
import type { ChannelsSelectElement as ChannelsSelectElementType } from '@rocket.chat/ui-kit';
import { BlockContext } from '@rocket.chat/ui-kit';
import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import { contextualBarParser } from '../../surfaces/index.js';
import ChannelsSelectElement from './ChannelsSelectElement.js';
import { useChannelsData } from './hooks/useChannelsData.js';

const channelsBlock: ChannelsSelectElementType = {
	type: 'channels_select',
	appId: 'test',
	blockId: 'test',
	actionId: 'test',
};

jest.mock('./hooks/useChannelsData');

const mockedOptions: ReturnType<typeof useChannelsData> = [
	{
		value: 'channel1_id',
		label: {
			name: 'Channel 1',
			avatarETag: 'test',
			type: RoomType.CHANNEL,
		},
	},
	{
		value: 'channel2_id',
		label: {
			name: 'Channel 2',
			avatarETag: 'test',
			type: RoomType.CHANNEL,
		},
	},
	{
		value: 'channel3_id',
		label: {
			name: 'Channel 3',
			avatarETag: 'test',
			type: RoomType.CHANNEL,
		},
	},
];

const mockUseChannelsData = jest.mocked(useChannelsData);
mockUseChannelsData.mockReturnValue(mockedOptions);

describe('UiKit ChannelsSelect Element', () => {
	beforeAll(() => {
		jest.useFakeTimers();
	});

	afterAll(() => {
		jest.useRealTimers();
	});

	const renderElement = () =>
		render(
			<MockedServerContext>
				<ChannelsSelectElement index={0} block={channelsBlock} context={BlockContext.FORM} surfaceRenderer={contextualBarParser} />
			</MockedServerContext>,
		);

	it('should render a UiKit channel selector', async () => {
		renderElement();
		expect(await screen.findByRole('textbox')).toBeInTheDocument();
	});

	it('should open the channel selector', async () => {
		renderElement();
		const input = await screen.findByRole('textbox');
		await userEvent.click(input, { delay: null });

		expect(await screen.findByRole('listbox')).toBeInTheDocument();
	});

	it('should select a channel', async () => {
		renderElement();
		const input = await screen.findByRole('textbox');

		await userEvent.click(input, { delay: null });

		const option = (await screen.findAllByRole('option'))[0];
		await userEvent.click(option, { delay: null });

		const selected = await screen.findByRole('button');
		expect(selected).toHaveValue('channel1_id');
	});
});
