import { mockAppRoot } from '@rocket.chat/mock-providers';
import { renderHook, waitFor } from '@testing-library/react';

import { useCallsRoomAction } from './useCallsRoomAction';

type RenderActionOptions = {
	licensed?: boolean;
	enabled?: Partial<Record<'DMs' | 'Channels' | 'Teams' | 'Groups', boolean>>;
};

const renderAction = ({ licensed = true, enabled = {} }: RenderActionOptions = {}) => {
	const getLicenses = jest.fn(async () => ({ license: { activeModules: licensed ? ['videoconference-enterprise'] : [] } }));

	const wrapper = mockAppRoot()
		.withJohnDoe()
		.withSetting('VideoConf_Enable_DMs', enabled.DMs ?? true)
		.withSetting('VideoConf_Enable_Channels', enabled.Channels ?? true)
		.withSetting('VideoConf_Enable_Teams', enabled.Teams ?? true)
		.withSetting('VideoConf_Enable_Groups', enabled.Groups ?? true)
		.withEndpoint('GET', '/v1/licenses.info', getLicenses as any)
		.build();

	return { ...renderHook(() => useCallsRoomAction(), { wrapper }), getLicenses };
};

it('opens the calls panel from the kebab menu in the types of room with video calls disabled', async () => {
	const { result } = renderAction({ enabled: { DMs: false, Teams: false } });

	await waitFor(() => expect(result.current).toBeDefined());
	expect(result.current).toMatchObject({ id: 'calls', title: 'Calls', groups: ['direct', 'direct_multiple', 'team'] });
	expect(result.current?.action).toBeUndefined();
});

it('is absent while every type of room has video calls, since the video call button reaches the history', async () => {
	const { result, getLicenses } = renderAction();

	await waitFor(() => expect(getLicenses).toHaveBeenCalled());

	expect(result.current).toBeUndefined();
});

it('is absent without a license that includes the call history', async () => {
	const { result, getLicenses } = renderAction({ licensed: false, enabled: { Channels: false } });

	await waitFor(() => expect(getLicenses).toHaveBeenCalled());

	expect(result.current).toBeUndefined();
});
