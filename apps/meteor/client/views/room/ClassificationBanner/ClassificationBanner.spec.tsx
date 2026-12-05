import type { IRoom } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';

import ClassificationBanner from './ClassificationBanner';
import FakeRoomProvider from '../../../../tests/mocks/client/FakeRoomProvider';

const booleanSetting = { packageValue: false, blocked: false, public: true, type: 'boolean' as const };

const getRoomInfo = jest.fn();

const classificationBanner = {
	style: 'classic' as const,
	position: 'top' as const,
	uppercase: true,
	monospace: false,
	text: 'UNCLASSIFIED',
	segments: [],
	backgroundColor: '#007a33',
	color: '#FFFFFF',
};

const renderBanner = (room: Partial<IRoom>, bannersEnabled: boolean, { position = 'top' }: { position?: 'top' | 'topAndBottom' } = {}) =>
	render(
		<>
			<ClassificationBanner />
			<ClassificationBanner placement='bottom' />
		</>,
		{
			wrapper: mockAppRoot()
				.withSetting('ABAC_Classification_Banners_Enabled', bannersEnabled, booleanSetting)
				.withEndpoint('GET', '/v1/rooms.info', () => {
					getRoomInfo();
					return { room: null, classificationBanner: { ...classificationBanner, position } };
				})
				.wrap((children) => <FakeRoomProvider roomOverrides={room}>{children}</FakeRoomProvider>)
				.build(),
		},
	);

describe('ClassificationBanner', () => {
	beforeEach(() => {
		getRoomInfo.mockClear();
	});

	it('should render the banner rooms.info returns for a room that is not ABAC managed', async () => {
		renderBanner({ _id: 'dm', t: 'd' }, true);

		expect(await screen.findByRole('region', { name: 'ABAC_Classification_Banner' })).toHaveTextContent('UNCLASSIFIED');
	});

	it('should repeat the banner below the composer when configured for top and bottom, announced once', async () => {
		renderBanner({ _id: 'dm', t: 'd' }, true, { position: 'topAndBottom' });

		expect(await screen.findByRole('region', { name: 'ABAC_Classification_Banner' })).toHaveTextContent('UNCLASSIFIED');
		expect(screen.getAllByText('UNCLASSIFIED')).toHaveLength(2);
		expect(screen.getAllByRole('region', { name: 'ABAC_Classification_Banner' })).toHaveLength(1);
	});

	it('should show the banner on top only when configured for the top', async () => {
		renderBanner({ _id: 'dm', t: 'd' }, true);

		expect(await screen.findByRole('region', { name: 'ABAC_Classification_Banner' })).toHaveTextContent('UNCLASSIFIED');
		expect(screen.getAllByText('UNCLASSIFIED')).toHaveLength(1);
	});

	it('should not call rooms.info or render a banner while classification banners are disabled', () => {
		renderBanner({ _id: 'dm', t: 'd' }, false);

		expect(screen.queryByRole('region', { name: 'ABAC_Classification_Banner' })).not.toBeInTheDocument();
		expect(getRoomInfo).not.toHaveBeenCalled();
	});
});
