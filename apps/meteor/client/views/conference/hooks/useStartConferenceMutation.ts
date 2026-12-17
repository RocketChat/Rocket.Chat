import type { CallPreferences } from '@rocket.chat/ui-conference/window';
import { useEndpoint, useRouter } from '@rocket.chat/ui-contexts';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { videoConferenceQueryKeys } from '../../../lib/queryKeys';

/** Creates the conference, or answers the one already live, and says which call it is. */
export type StartConferenceRequest = (options: { name?: string; ring: boolean }) => Promise<{ callId: string }>;

/**
 * Starts a conference through `request`, joins it with the devices chosen on the preflight, and puts the call in
 * place of the screen that started it.
 */
export const useStartConferenceMutation = (request: StartConferenceRequest, { isDirect }: { isDirect: boolean }) => {
	const router = useRouter();
	const queryClient = useQueryClient();
	const joinConference = useEndpoint('POST', '/v1/video-conference.join');
	const cancelConference = useEndpoint('POST', '/v1/video-conference.cancel');

	return useMutation({
		mutationFn: async ({ state, name, ring }: { state: CallPreferences; name?: string; ring?: boolean }) => {
			const { callId } = await request({ name, ring: ring ?? true });

			try {
				const joined = await joinConference({ callId, state });

				return { callId, joined };
			} catch (error) {
				// A direct call nobody could enter is cancelled, so it stops ringing.
				if (isDirect) {
					try {
						await cancelConference({ callId });
					} catch {
						// Nothing better to do with it: what the user has to hear is why the join failed.
					}
				}

				throw error;
			}
		},
		onSuccess: ({ callId, joined }) => {
			// Handing the join on through the cache is what stops the conference page asking the same questions
			// again the moment it opens: the user has answered them, and is already in the call.
			queryClient.setQueryData(videoConferenceQueryKeys.join(callId), joined);

			// Replaces this screen in history, so reloading the window — or reaching it again from anywhere else —
			// lands on the conference rather than starting a second one.
			router.navigate({ name: 'conference', params: { id: callId } }, { replace: true });
		},
	});
};
