import { MediaCall, VideoConf } from '@rocket.chat/core-services';
import type { VideoConference } from '@rocket.chat/core-typings';
import { MediaCalls, VideoConference as VideoConferenceModel } from '@rocket.chat/models';

import type { ServiceConfiguration } from '../definition/ServiceConfiguration';
import type { SerializedServiceConfigurationRequest } from '../definition/ServiceConfigurationRequest';
import { logger } from '../logger';
import { PexipEndpoint } from './endpoint';

export class ServerConfigurationEndpoint extends PexipEndpoint {
	public async get(serviceRequest: SerializedServiceConfigurationRequest): Promise<ServiceConfiguration | null> {
		const { local_alias: alias, protocol = null, remote_alias: participantUri = null, call_direction: direction } = serviceRequest;
		logger.debug({ msg: 'Processing Pexip Policy Server Request', alias, protocol });

		if (!alias) {
			logger.error(`No call identification received in the request.`);
			return null;
		}

		const identification = this.getIdentificationFromAlias(alias);
		const participantSipUri = protocol === 'sip' && direction === 'dial_in' ? participantUri : null;

		const isSipParticipant = protocol === 'sip';

		return this.getServiceConfigurationForIdentification(identification, participantSipUri, isSipParticipant);
	}

	private async getServiceConfigurationForIdentification(
		identification: string,
		participantSipUri: string | null,
		isSipParticipant: boolean,
	): Promise<ServiceConfiguration | null> {
		const call = (await this.getCallByIdentification(identification)) || (await this.initializeScheduledConference(identification));
		if (!call) {
			logger.error({ msg: 'Invalid call identification', identification });
			return null;
		}

		const conferenceTitle = 'title' in call && call.title;
		const title = conferenceTitle || 'Rocket.Chat';

		const [hostPin, guestPin] = await this.pexip.createAndStorePinsForCall(call);

		const isEscalation = await this.detectVoiceCallEscalation(call, participantSipUri);
		const canSkipPin = isEscalation || (isSipParticipant && this.pexip.settings.pins.skipForSip);
		const guestPinToUse = canSkipPin ? null : guestPin;

		const callType = call.type === 'videoconference' && call.callType === 'audio' ? 'audio' : 'video';

		return this.makeServiceConfiguration(call._id, title, hostPin, guestPinToUse, callType);
	}

	/** A booked alias nobody has reached yet: dialling it is what starts its conference. */
	private async initializeScheduledConference(identification: string): Promise<VideoConference | null> {
		if (identification.match(/\D/g)) {
			return null;
		}

		try {
			const callId = await VideoConf.initializeScheduledConferenceBySipAlias(identification);
			return callId ? await VideoConferenceModel.findOneById(callId) : null;
		} catch (err) {
			logger.error({ msg: 'Failed to start the scheduled conference for a dialled alias', identification, err });
			return null;
		}
	}

	private makeServiceConfiguration(
		name: string,
		title: string,
		hostPin: string,
		guestPin: string | null,
		callType: 'audio' | 'video',
	): ServiceConfiguration {
		const { customization } = this.pexip.settings;

		return {
			service_type: 'conference',
			name,
			service_tag: 'rocket.chat',
			description: title,
			...(hostPin ? { pin: hostPin } : {}),
			allow_guests: true,
			...(guestPin ? { guest_pin: guestPin } : {}),
			locked: customization.locked,
			ivr_theme_name: customization.themeName,
			call_type: callType,
			view: customization.meetingLayout,
			local_display_name: title,
			enable_overlay_text: customization.overlayText,
		};
	}

	private async detectVoiceCallEscalation(conference: VideoConference, participantUri: string | null): Promise<boolean> {
		if (!participantUri) {
			return false;
		}

		const { sipAlias, mediaCallIds: linkedMediaCallIds } = conference;

		if (!sipAlias) {
			return false;
		}

		const participantSipExtension = this.normalizeSipExtension(this.getIdentificationFromAlias(participantUri));

		if (!participantSipExtension) {
			logger.debug({ msg: 'Someone connected to a Pexip Conference via SIP, but we could not identify them.' });
			return false;
		}

		try {
			logger.debug({
				msg: 'Pexip Participant joined via SIP',
				sipAlias: conference.sipAlias,
				conferenceId: conference._id,
				participantSipExtension,
			});

			const mediaCallIds = await MediaCalls.findAllNotOverByOppositeSipExtension(participantSipExtension, { projection: { _id: 1 } })
				.map(({ _id }) => _id)
				.toArray();

			if (mediaCallIds.length !== 1) {
				// Check if the user is already linked to the conference
				if (linkedMediaCallIds?.length) {
					if (await MediaCalls.isUserSipExtensionInCallIds(participantSipExtension, linkedMediaCallIds)) {
						logger.debug({ msg: 'User already had a media call linked to the conference' });
						return true;
					}

					if (await this.isSipPeerOfCallIds(participantSipExtension, linkedMediaCallIds)) {
						logger.debug({ msg: 'SIP Participant is the external peer of a media call linked to the conference' });
						return true;
					}
				}

				logger.debug({ msg: 'Could not identify the media call that the SIP Participant is connecting from', calls: mediaCallIds });
				return mediaCallIds.length > 0;
			}

			const [mediaCallId] = mediaCallIds;

			const updateResult = await VideoConferenceModel.addMediaCallIdByConferenceId(conference._id, mediaCallId);
			if (updateResult.modifiedCount) {
				logger.debug({ msg: 'Media Call linked to Conference', conference: conference._id, call: mediaCallId });
				await MediaCall.flagAsRemotelyEscalatedByCallId(mediaCallId);
			}
		} catch (err) {
			logger.error({ msg: 'Unexpected error handling Pexip Voice to Video Escalation', err });
		}

		return true;
	}

	/** Whether the participant is the non-Rocket.Chat party of a voice call that was escalated into the conference. */
	private async isSipPeerOfCallIds(participantSipExtension: string, callIds: string[]): Promise<boolean> {
		const participantNumber = this.normalizePhoneIdentity(participantSipExtension);
		if (!participantNumber) {
			return false;
		}

		const calls = await MediaCalls.findAllByCallIds(callIds, { projection: { caller: 1, callee: 1 } }).toArray();

		return calls.some(({ caller, callee }) =>
			[caller, callee].some(
				(contact) =>
					contact.type === 'sip' &&
					[contact.sipExtension, contact.id].some((identity) => this.normalizePhoneIdentity(identity) === participantNumber),
			),
		);
	}

	private normalizePhoneIdentity(value: string | undefined): string {
		return value?.replace(/\D/g, '') ?? '';
	}
}
