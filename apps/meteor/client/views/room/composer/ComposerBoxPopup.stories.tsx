import { ItemContent, ItemTitle } from '@rocket.chat/fuselage';
import type { Meta, StoryObj } from '@storybook/react';
import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactElement } from 'react';

import type { ComposerBoxPopupProps } from './ComposerBoxPopup';
import ComposerBoxPopup from './ComposerBoxPopup';

type Option = { _id: string; name: string };

const success = (data: Option[]) => ({ isSuccess: true, isLoading: false, fetchStatus: 'idle', data }) as UseQueryResult<Option[]>;
const loading = { isSuccess: false, isLoading: true, fetchStatus: 'fetching' } as UseQueryResult<Option[]>;

const options = [
	{ _id: 'rocket.cat', name: 'rocket.cat' },
	{ _id: 'john.doe', name: 'john.doe' },
	{ _id: 'jane.roe', name: 'jane.roe' },
];

// `memo` drops the popup's type parameter, so the story names the option type it renders.
const OptionPopup = ComposerBoxPopup as unknown as (props: ComposerBoxPopupProps<Option>) => ReactElement;

const renderItem = ({ item }: { item: Option }) => (
	<ItemContent>
		<ItemTitle>{item.name}</ItemTitle>
	</ItemContent>
);

const meta = {
	render: (args) => <OptionPopup {...args} />,
	args: { title: 'People', items: [success(options)], focused: options[1], select: () => undefined, renderItem },
	decorators: [
		(Story) => (
			<div style={{ display: 'flex', flexDirection: 'column', width: 480 }}>
				<Story />
			</div>
		),
	],
} satisfies Meta<ComposerBoxPopupProps<Option>>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithoutTitle: Story = { args: { title: undefined } };

export const Loading: Story = { args: { items: [loading] } };

export const NoResults: Story = { args: { items: [success([])] } };
