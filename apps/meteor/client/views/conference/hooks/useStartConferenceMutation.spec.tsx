import { mockAppRoot } from '@rocket.chat/mock-providers';
import { QueryClient } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';

import { videoConferenceQueryKeys } from '../../../lib/queryKeys';
import { useStartConferenceMutation } from './useStartConferenceMutation';

const state = { mic: true, cam: false };
const joined = { url: '', providerName: 'livekit' };

const renderMutation = ({
	isDirect = false,
	join = jest.fn(async () => joined as any),
	request = jest.fn(async () => ({ callId: 'call-id' })),
}: {
	isDirect?: boolean;
	join?: jest.Mock;
	request?: jest.Mock;
} = {}) => {
	const cancel = jest.fn(async () => null as any);
	const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
	// What the cache held when the window moved to the call: the conference page reads the join from there.
	const joinAtNavigation: unknown[] = [];
	const navigate = jest.fn(() => {
		joinAtNavigation.push(queryClient.getQueryData(videoConferenceQueryKeys.join('call-id')));
	});

	const view = renderHook(() => useStartConferenceMutation(request, { isDirect }), {
		wrapper: mockAppRoot()
			.withJohnDoe()
			.withQueryClient(queryClient)
			.withRouter({ navigate })
			.withEndpoint('POST', '/v1/video-conference.join', join)
			.withEndpoint('POST', '/v1/video-conference.cancel', cancel)
			.build(),
	});

	return { ...view, request, join, cancel, navigate, joinAtNavigation };
};

it('asks for the start with the name and ringing chosen, ringing unless told otherwise', async () => {
	const { result, request, navigate } = renderMutation();

	act(() => result.current.mutate({ state, name: 'Release planning' }));
	await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1));
	expect(request).toHaveBeenLastCalledWith({ name: 'Release planning', ring: true });

	act(() => result.current.mutate({ state, ring: false }));
	await waitFor(() => expect(navigate).toHaveBeenCalledTimes(2));
	expect(request).toHaveBeenLastCalledWith({ name: undefined, ring: false });
});

it('joins the conference it started with the devices chosen', async () => {
	const { result, join, navigate } = renderMutation();

	act(() => result.current.mutate({ state }));

	await waitFor(() => expect(navigate).toHaveBeenCalled());
	expect(join).toHaveBeenCalledWith({ callId: 'call-id', state });
});

// Replaced, so reloading the window lands on the call rather than on a second start.
it('moves the window to the call, with the join already in the cache', async () => {
	const { result, navigate, joinAtNavigation } = renderMutation();

	act(() => result.current.mutate({ state }));

	await waitFor(() => expect(navigate).toHaveBeenCalledWith({ name: 'conference', params: { id: 'call-id' } }, { replace: true }));
	expect(joinAtNavigation).toEqual([joined]);
});

describe('a join that fails after the start', () => {
	const failingJoin = () =>
		jest.fn(async () => {
			throw new Error('join failed');
		});

	// A direct call is ringing someone by now; leaving it would ring them into a call nobody is in.
	it('cancels a direct call whose join failed', async () => {
		const { result, cancel, navigate } = renderMutation({ isDirect: true, join: failingJoin() });

		act(() => result.current.mutate({ state }));

		await waitFor(() => expect(result.current.error).toBeTruthy());
		expect(cancel).toHaveBeenCalledWith({ callId: 'call-id' });
		expect(navigate).not.toHaveBeenCalled();
	});

	it('leaves a group conference whose join failed to the empty-call sweep', async () => {
		const { result, cancel, navigate } = renderMutation({ join: failingJoin() });

		act(() => result.current.mutate({ state }));

		await waitFor(() => expect(result.current.error).toBeTruthy());
		expect(cancel).not.toHaveBeenCalled();
		expect(navigate).not.toHaveBeenCalled();
	});
});

it('reports the error of a failed start', async () => {
	const failure = { success: false, error: 'error-invalid-conference-room' };
	const { result, join, navigate } = renderMutation({
		request: jest.fn(async () => {
			throw failure;
		}),
	});

	act(() => result.current.mutate({ state }));

	await waitFor(() => expect(result.current.error).toBe(failure));
	expect(join).not.toHaveBeenCalled();
	expect(navigate).not.toHaveBeenCalled();
});
