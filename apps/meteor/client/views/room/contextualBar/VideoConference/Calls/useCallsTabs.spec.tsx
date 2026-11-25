import type { IRoom } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, renderHook, waitFor } from '@testing-library/react';

import { useCallsTabs } from './useCallsTabs';
import { createFakeRoom } from '../../../../../../tests/mocks/data';

let fakeRoom: IRoom = createFakeRoom({ t: 'c' });

jest.mock('../../../contexts/RoomContext', () => ({
	useRoom: () => fakeRoom,
}));

type RenderTabsOptions = {
	embedded?: boolean;
	licensed?: boolean;
	conferenceWindowEnabled?: boolean;
	enabled?: boolean;
};

const renderTabs = ({ embedded = true, licensed = true, conferenceWindowEnabled = true, enabled }: RenderTabsOptions = {}) => {
	const getCapabilities = jest.fn(async () => ({ capabilities: { embedded } }));
	const getLicenses = jest.fn(async () => ({ license: { activeModules: licensed ? ['videoconference-enterprise'] : [] } }));

	const wrapper = mockAppRoot()
		.withJohnDoe()
		.withSetting('VideoConf_Conference_Window_Enabled', conferenceWindowEnabled)
		.withEndpoint('GET', '/v1/video-conference.capabilities', getCapabilities as any)
		.withEndpoint('GET', '/v1/licenses.info', getLicenses as any)
		.build();

	return { ...renderHook(() => useCallsTabs(enabled), { wrapper }), getCapabilities, getLicenses };
};

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));

beforeEach(() => {
	fakeRoom = createFakeRoom({ t: 'c' });
});

it('offers the links, then the history, with a provider that runs calls inside Rocket.Chat and a license with history', async () => {
	const { result } = renderTabs();

	await waitFor(() => expect(result.current).toEqual(['links', 'history']));
});

it('offers no links with a provider that runs calls elsewhere', async () => {
	const { result, getCapabilities } = renderTabs({ embedded: false });
	await waitFor(() => expect(getCapabilities).toHaveBeenCalled());

	await waitFor(() => expect(result.current).toEqual(['history']));
});

it('offers no history without a license that includes it', async () => {
	const { result, getLicenses } = renderTabs({ licensed: false });
	await waitFor(() => expect(getLicenses).toHaveBeenCalled());

	await waitFor(() => expect(result.current).toEqual(['links']));
});

it('offers no links, and asks the provider nothing, while the call window is off', async () => {
	const { result, getCapabilities } = renderTabs({ conferenceWindowEnabled: false });

	await waitFor(() => expect(result.current).toEqual(['history']));
	expect(getCapabilities).not.toHaveBeenCalled();
});

it('offers no history in a federated room', async () => {
	fakeRoom = createFakeRoom({ t: 'c', federated: true } as Partial<IRoom>);

	const { result } = renderTabs();
	await settle();

	await waitFor(() => expect(result.current).toEqual(['links']));
});

it('offers nothing, and asks the provider nothing, in an omnichannel room', async () => {
	fakeRoom = createFakeRoom({ t: 'l' });

	const { result, getCapabilities } = renderTabs();
	await settle();

	expect(result.current).toEqual([]);
	expect(getCapabilities).not.toHaveBeenCalled();
});

it('offers nothing, and asks the provider nothing, unless enabled', async () => {
	const { result, getCapabilities } = renderTabs({ enabled: false });
	await settle();

	expect(result.current).toEqual([]);
	expect(getCapabilities).not.toHaveBeenCalled();
});
