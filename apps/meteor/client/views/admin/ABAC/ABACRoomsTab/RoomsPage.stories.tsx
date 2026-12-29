import type { Meta, StoryObj } from '@storybook/react';

import { createFakeRoom } from '../../../../../tests/mocks/data';
import type { AppRootCustomizer } from '../../../../stories/appRoot';
import { appRoot } from '../../../../stories/appRoot';
import { serialize } from '../../../../stories/serialize';
import RoomsPage from './RoomsPage';

const rooms = [
	createFakeRoom({
		_id: 'finance',
		t: 'p',
		name: 'finance',
		fname: 'Finance',
		usersCount: 12,
		abacAttributes: [{ key: 'department', values: ['finance'] }],
	}),
	createFakeRoom({
		_id: 'incident-response',
		t: 'p',
		name: 'incident-response',
		fname: 'Incident response',
		usersCount: 48,
		abacAttributes: [
			{ key: 'clearance', values: ['secret', 'top-secret'] },
			{ key: 'team', values: ['security'] },
		],
	}),
];

const withABAC =
	(listed: typeof rooms): AppRootCustomizer =>
	(root) =>
		root
			.withJohnDoe()
			.withLicense(['abac'])
			.withSetting('ABAC_Enabled', true)
			.withEndpoint('GET', '/v1/abac/rooms', () => ({ rooms: serialize(listed), count: listed.length, offset: 0, total: listed.length }));

export default {
	tags: ['visual-regression'],
	component: RoomsPage,
	parameters: {
		layout: 'padded',
	},
} satisfies Meta<typeof RoomsPage>;

type Story = StoryObj<typeof RoomsPage>;

export const Default: Story = {
	parameters: appRoot(withABAC(rooms)),
};

export const Empty: Story = {
	parameters: appRoot(withABAC([])),
};

export const WithoutLicense: Story = {
	parameters: appRoot((root) =>
		root
			.withJohnDoe()
			.withLicense([])
			.withEndpoint('GET', '/v1/abac/rooms', () => ({ rooms: serialize(rooms), count: rooms.length, offset: 0, total: rooms.length })),
	),
};
