import type { IBlock } from '@rocket.chat/apps-engine/definition/uikit';
import { MediaCall } from '@rocket.chat/core-services';
import type { VideoConferenceJoinOptions } from '@rocket.chat/core-services';
import type { VideoConference, IVideoConferenceUser, RequiredField } from '@rocket.chat/core-typings';
import { MediaCalls } from '@rocket.chat/models';

import type { Pexip } from './Pexip';
import { logger } from './logger';

export class PexipVideoConfProvider {
	public readonly name = 'Pexip';

	public readonly capabilities = {
		mic: false,
		cam: false,
		title: true,
		persistentChat: true,
		providerPresence: true,
	};

	constructor(public readonly pexip: Pexip) {
		//
	}

	public async isFullyConfigured(): Promise<boolean> {
		const { baseUrl, pins } = this.pexip.settings;

		if (!baseUrl) {
			return false;
		}

		// If both host and guest pins are set to the same value, it's an invalid configuration
		if (pins.host && pins.host === pins.guest) {
			return false;
		}

		return true;
	}

	public async generateUrl(call: VideoConference): Promise<string> {
		const { baseUrl, meetingUrl } = this.pexip.settings;

		if (!baseUrl) {
			throw new Error('Pexip URL is not configured');
		}

		const relativeUrl = meetingUrl.replace('{callId}', call._id);

		return `${baseUrl}${relativeUrl}`;
	}

	/**
	 * The address this particular person should open, from the conference's own.
	 *
	 * Built through `URL` rather than by appending: the call's url is whatever the workspace's meeting-url
	 * setting produced, so whether it already carries a query is not ours to assume — and a display name is
	 * user input that has to be encoded rather than concatenated.
	 */
	public async customizeUrl(
		call: RequiredField<VideoConference, 'url'>,
		user: IVideoConferenceUser | undefined,
		options?: VideoConferenceJoinOptions,
	): Promise<string> {
		const pin = await this.getPinForUser(call, user);
		const escalationParams = this.getEscalationParams();

		const url = new URL(call.url);

		if (user) {
			const { _id: uid, name } = user;

			if (escalationParams?.size && (await this.isEscalatedUser(call, uid))) {
				for (const [key, value] of escalationParams) {
					url.searchParams.set(key, value);
				}
			}

			if (name) {
				url.searchParams.set('name', name);
			}

			// Pexip hands the tag back with the participant in its events, which is how a participant is told
			// apart from a namesake without leaning on the display name. Set after the escalation params so
			// none of them can claim it.
			url.searchParams.set('callTag', uid);
		}

		// Only an explicit `false` mutes: the caller saying nothing about a device is not the same as the caller
		// asking for it to be off.
		if (options?.mic === false) {
			url.searchParams.set('muteMicrophone', 'true');
		}

		if (options?.cam === false) {
			url.searchParams.set('muteCamera', 'true');
		}

		url.searchParams.set('pin', pin);

		return url.toString();
	}

	public async onUserJoin(call: VideoConference, user?: IVideoConferenceUser): Promise<void> {
		logger.debug({ msg: 'Pexip.onUserJoin', conferenceId: call._id, userId: user?._id });
		if (!user || !call.mediaCallIds?.length) {
			return;
		}

		void this.autoEscalateCallBasedOnConferenceJoin(call.mediaCallIds, user._id).catch((err) => {
			logger.error({ msg: 'Unexpected error flagging media call as auto escalated', err });
		});
	}

	private getEscalationParams(): URLSearchParams | null {
		try {
			return new URLSearchParams(this.pexip.settings.escalationParams);
		} catch (err) {
			logger.error({ msg: 'Failed to parse Pexip Escalation Params', err });
			return null;
		}
	}

	private async isEscalatedUser(conference: VideoConference, uid: string): Promise<boolean> {
		const { mediaCallIds } = conference;

		if (!mediaCallIds?.length) {
			return false;
		}

		return MediaCalls.isUserInCallIds(uid, mediaCallIds);
	}

	public async onNewVideoConference(call: VideoConference): Promise<void> {
		// Generate pins for this call and keep them stored in the providerData.
		await this.pexip.createAndStorePinsForCall(call);
	}

	public async getVideoConferenceInfo(call: VideoConference, user: IVideoConferenceUser | undefined): Promise<Array<IBlock>> {
		const lines: Array<string> = [];

		const siteUrl = this.pexip.settings.workspace.siteUrl.replace(/\/+$/, '');
		lines.push(`**URL:** ${siteUrl}/conference/${call._id}`);

		const [hostPin, guestPin] = await this.pexip.createPinsForCall(call);

		if (await this.pexip.isUserCallHost(call, user)) {
			lines.push(`**Host Pin:** ${hostPin}`);
		}

		lines.push(`**Guest Pin:** ${guestPin}`);

		if (call.sipAlias) {
			lines.push(`**SIP Alias:** ${call.sipAlias}`);
		}

		return [
			{
				blockId: 'videoconf-info',
				type: 'section',
				text: {
					type: 'mrkdwn',
					text: lines.join('\n'),
				},
			} as IBlock,
		];
	}

	private async autoEscalateCallBasedOnConferenceJoin(mediaCallIds: string[], uid: string): Promise<void> {
		logger.debug({ msg: 'Pexip.autoEscalateCallBasedOnConferenceJoin', mediaCallIds, uid });
		const [mediaCall] = await MediaCalls.findAllPendingEscalationByUidAndCallIds(uid, mediaCallIds, { limit: 1 }).toArray();
		if (!mediaCall) {
			return;
		}

		await MediaCall.hangupAutoEscalatedCall(mediaCall, uid);
	}

	private async getPinForUser(call: VideoConference, user: IVideoConferenceUser | undefined): Promise<string> {
		const [hostPin, guestPin] = await this.pexip.createPinsForCall(call);

		if (await this.pexip.isUserCallHost(call, user)) {
			return hostPin;
		}

		return guestPin;
	}
}
