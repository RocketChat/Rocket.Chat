import { VideoConf } from '@rocket.chat/core-services';
import { VideoConferenceStatus } from '@rocket.chat/core-typings';
import { callServer } from '@rocket.chat/media-calls';
import { MediaCalls, VideoConference as VideoConferenceModel } from '@rocket.chat/models';

import type {
	ConferenceEndedEventData,
	EventSinkRequest,
	ParticipantDisconnectedEventData,
	ParticipantStatusEventData,
} from '../definition';
import { logger } from '../logger';
import { PexipEndpoint } from './endpoint';

/** Whether the participant is waiting for a host to let them in: in the lobby, or at the PIN prompt. */
const isWaiting = (data: ParticipantStatusEventData): boolean => data.service_type === 'waiting_room' || data.service_type === 'ivr';

/** Pexip stamps its events in seconds since the epoch. A missing stamp is read as the event arriving now. */
const fromPexipTime = (seconds: number | undefined): Date => (seconds ? new Date(seconds * 1000) : new Date());

export class EventSinkEndpoint extends PexipEndpoint {
	public async post(event: EventSinkRequest): Promise<void> {
		switch (event.event) {
			case 'conference_ended':
				return this.processConferenceEnded(event.data);
			case 'participant_connected':
				return this.processParticipantConnected(event.data);
			case 'participant_updated':
				return this.processParticipantUpdated(event.data);
			case 'participant_disconnected':
				return this.processParticipantDisconnected(event.data);
		}
	}

	protected async processConferenceEnded(data: ConferenceEndedEventData): Promise<void> {
		try {
			// TODO: end call by sip alias
			await VideoConf.setStatus(data.name, VideoConferenceStatus.ENDED);
		} catch (err) {
			// The name may be an alias rather than a callId, and there is nothing to do with one here.
			logger.error({ msg: 'Failed to flag conference as ended', err });
		}
	}

	protected async processParticipantConnected(data: ParticipantStatusEventData): Promise<void> {
		const { destination_alias: conferenceUri, source_alias: participantUri, protocol, call_direction: direction } = data;
		if (!conferenceUri || direction !== 'in') {
			return;
		}

		const identification = this.getIdentificationFromAlias(conferenceUri);
		if (!identification) {
			return;
		}

		this.identifyParticipant(identification, data);

		// Counting somebody in is not worth holding up the acknowledgement Pexip is waiting for.
		void this.confirmParticipantConnected(identification, protocol, participantUri).catch((err) => {
			logger.error({
				msg: 'Unexpected error while confirming call participant connected',
				err,
				method: 'EventSinkEndpoint.processParticipantConnected',
				identification,
				protocol,
				participantUri,
			});
		});
	}

	/** Follows a connection out of the lobby or the PIN prompt. Every other change Pexip reports here is of no interest. */
	protected async processParticipantUpdated(data: ParticipantStatusEventData): Promise<void> {
		const { destination_alias: conferenceUri, call_direction: direction, call_tag: uid, uuid: id } = data;
		if (!conferenceUri || direction !== 'in' || !id) {
			return;
		}

		const identification = this.getIdentificationFromAlias(conferenceUri);
		if (!identification) {
			return;
		}

		void this.getCallByIdentification(identification)
			.then((call) => {
				if (!call) {
					return;
				}

				return uid
					? VideoConf.setProviderParticipantWaiting(call._id, uid, id, isWaiting(data))
					: VideoConf.setExternalParticipantWaiting(call._id, id, isWaiting(data));
			})
			.catch((err) => {
				logger.error({ msg: 'Failed to update a call participant', err, identification, uid, participantId: id });
			});
	}

	protected async processParticipantDisconnected(data: ParticipantDisconnectedEventData): Promise<void> {
		const { destination_alias: conferenceUri, call_direction: direction } = data;
		if (!conferenceUri || direction !== 'in') {
			return;
		}

		const identification = this.getIdentificationFromAlias(conferenceUri);
		if (!identification) {
			return;
		}

		this.identifyParticipant(identification, data, fromPexipTime(data.end_time));
	}

	/**
	 * Records the connection against the member it belongs to. The call tag is the user id the join url carried,
	 * so a participant without one is somebody who did not join through Rocket.Chat, recorded on the call instead.
	 *
	 * Not awaited, like everything else here: Pexip is waiting for the acknowledgement.
	 */
	protected identifyParticipant(identification: string, data: ParticipantStatusEventData, leftAt?: Date): void {
		const { call_tag: uid, uuid: id, connect_time: connectTime } = data;
		if (!id) {
			return;
		}

		const participant = {
			id,
			connectedAt: fromPexipTime(connectTime),
			...(leftAt && { leftAt }),
			...(isWaiting(data) && { waiting: true as const }),
		};

		void this.getCallByIdentification(identification)
			.then((call) => {
				if (!call) {
					return;
				}

				return uid
					? VideoConf.recordProviderParticipant(call._id, uid, participant)
					: VideoConf.recordExternalParticipant(call._id, participant);
			})
			.catch((err) => {
				logger.error({ msg: 'Failed to identify a call participant', err, identification, uid, participantId: id });
			});
	}

	protected async confirmParticipantConnected(
		identification: string,
		protocol: ParticipantStatusEventData['protocol'],
		participantUri: string,
	): Promise<void> {
		switch (protocol) {
			case 'WebRTC':
				return this.confirmWebRTCParticipantConnected(identification);
			case 'SIP':
				return this.confirmSipParticipantConnected(identification, participantUri);
		}
	}

	protected async confirmWebRTCParticipantConnected(identification: string): Promise<void> {
		const call = await VideoConferenceModel.increaseWebRTCParticipantCount(identification);
		if (!call) {
			logger.error({
				msg: 'Failed to register WebRTC participant on conference',
				identification,
				method: 'EventSinkEndpoint.confirmWebRTCParticipantConnected',
			});
			return;
		}

		// Conference hasn't been escalated from two sides yet
		if (!call.mediaCallIds?.length || call.mediaCallIds.length < 2) {
			return;
		}

		if (!call.sipParticipantCount) {
			logger.warn({
				msg: 'Conference escalated from media call on both sides but no sip participant has connected to it',
				method: 'EventSinkEndpoint.confirmWebRTCParticipantConnected',
			});
			return;
		}

		if (!call.webrtcParticipantCount || call.webrtcParticipantCount < 2) {
			return;
		}

		const mediaCalls = await MediaCalls.findAllNotOverByCallIds(call.mediaCallIds).toArray();
		for (const mediaCall of mediaCalls) {
			if (mediaCall.escalatedAt && mediaCall.escalatedByPeerAt) {
				await callServer.hangupEscalatedCall(mediaCall).catch((err) => {
					logger.error({
						msg: 'Unexpected error while hanging up a fully escalated voice call',
						err,
						method: 'EventSinkEndpoint.confirmWebRTCParticipantConnected',
					});
				});
			}
		}
	}

	protected async confirmSipParticipantConnected(identification: string, participantUri: string): Promise<void> {
		const call = await VideoConferenceModel.increaseSipParticipantCount(identification);
		if (!call) {
			logger.error({
				msg: 'Failed to register SIP participant on conference',
				identification,
				participantUri,
				method: 'EventSinkEndpoint.confirmSipParticipantConnected',
			});
		}
	}
}
