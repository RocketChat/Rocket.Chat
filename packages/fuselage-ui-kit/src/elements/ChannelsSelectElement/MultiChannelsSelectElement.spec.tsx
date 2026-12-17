import { MockedServerContext } from '@rocket.chat/mock-providers';
import type { MultiChannelsSelectElement as MultiChannelsSelectElementType } from '@rocket.chat/ui-kit';
import { BlockContext } from '@rocket.chat/ui-kit';
import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import { contextualBarParser } from '../../surfaces/index.js';
import { useChannelsData } from './hooks/useChannelsData.js';
import MultiChannelsSelectElement from './MultiChannelsSelectElement.js';

const channelsBlock: MultiChannelsSelectElementType = {
	type: 'multi_channels_select',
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
			type: 'c',
		},
	},
	{
		value: 'channel2_id',
		label: {
			name: 'Channel 2',
			avatarETag: 'test',
			type: 'c',
		},
	},
	{
		value: 'channel3_id',
		label: {
			name: 'Channel 3',
			avatarETag: 'test',
			type: 'c',
		},
	},
];

const mockUseChannelsData = jest.mocked(useChannelsData);
mockUseChannelsData.mockReturnValue(mockedOptions);

describe('UiKit MultiChannelsSelect Element', () => {
	beforeAll(() => {
		jest.useFakeTimers();
	});

	afterAll(() => {
		jest.useRealTimers();
	});

	const renderElement = () =>
		render(
			<MockedServerContext>
				<MultiChannelsSelectElement index={0} block={channelsBlock} context={BlockContext.FORM} surfaceRenderer={contextualBarParser} />
			</MockedServerContext>,
		);

	it('should render a UiKit multiple channels selector', async () => {
		renderElement();
		expect(await screen.findByRole('textbox')).toBeInTheDocument();
	});

	it('should open the channels selector', async () => {
		renderElement();
		const input = await screen.findByRole('textbox');
		await userEvent.click(input, { delay: null });

		expect(await screen.findByRole('listbox')).toBeInTheDocument();
	});

	it('should select channels', async () => {
		renderElement();
		const input = await screen.findByRole('textbox');

		await userEvent.click(input, { delay: null });

		const option1 = (await screen.findAllByRole('option'))[0];
		await userEvent.click(option1, { delay: null });

		const option2 = (await screen.findAllByRole('option'))[2];
		await userEvent.click(option2, { delay: null });

		const selected = await screen.findAllByRole('button');
		expect(selected[0]).toHaveValue('channel1_id');
		expect(selected[1]).toHaveValue('channel3_id');
	});

	it('should remove a selected channel', async () => {
		renderElement();
		const input = await screen.findByRole('textbox');

		await userEvent.click(input, { delay: null });

		const option1 = (await screen.findAllByRole('option'))[0];
		await userEvent.click(option1, { delay: null });

		const option2 = (await screen.findAllByRole('option'))[2];
		await userEvent.click(option2, { delay: null });

		const selected1 = (await screen.findAllByRole('button'))[0];
		expect(selected1).toHaveValue('channel1_id');
		await userEvent.click(selected1, { delay: null });

		const remainingSelected = (await screen.findAllByRole('button'))[0];
		expect(remainingSelected).toHaveValue('channel3_id');
	});
});
