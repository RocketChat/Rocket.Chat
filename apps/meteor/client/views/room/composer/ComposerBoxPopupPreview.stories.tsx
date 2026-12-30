import { mockAppRoot } from '@rocket.chat/mock-providers';
import type { Meta, StoryObj } from '@storybook/react';
import type { UseQueryResult } from '@tanstack/react-query';

import ComposerBoxPopupPreview from './ComposerBoxPopupPreview';

type PreviewItem = { _id: string; type: 'image' | 'video' | 'audio' | 'text' | 'other'; value: string };

const success = (data: PreviewItem[]) =>
	({ isSuccess: true, isLoading: false, fetchStatus: 'idle', data }) as UseQueryResult<PreviewItem[]>;

const meta = {
	component: ComposerBoxPopupPreview,
	args: {
		title: 'Giphy',
		rid: 'GENERAL',
		suspended: false,
		select: () => undefined,
		items: [
			success([
				{ _id: 'first', type: 'text', value: 'First result' },
				{ _id: 'second', type: 'text', value: 'Second result' },
				{ _id: 'third', type: 'other', value: '/giphy cat' },
			]),
		],
	},
	decorators: [
		mockAppRoot().buildStoryDecorator(),
		(Story) => (
			<div style={{ width: 480 }}>
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof ComposerBoxPopupPreview>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Loading: Story = {
	args: { items: [{ isSuccess: false, isLoading: true, fetchStatus: 'fetching' } as UseQueryResult<PreviewItem[]>] },
};
