import { VideoConf } from '@rocket.chat/core-services';
import { VideoConferenceStatus } from '@rocket.chat/core-typings';

import type {
	ConferenceEndedEventData,
	EventSinkRequest,
	ParticipantDisconnectedEventData,
	ParticipantStatusEventData,
} from '../definition';
import { logger } from '../logger';
import { PexipEndpoint } from './endpoint';

/** Pexip stamps its events in seconds since the epoch. A missing stamp is read as the event arriving now. */
const fromPexipTime = (seconds: number | undefined): Date => (seconds ? new Date(seconds * 1000) : new Date());

export class EventSinkEndpoint extends PexipEndpoint {
	public async post(event: EventSinkRequest): Promise<void> {
		switch (event.event) {
			case 'conference_ended':
				return this.processConferenceEnded(event.data);
			case 'participant_connected':
				return this.processParticipantConnected(event.data);
			case 'participant_disconnected':
				return this.processParticipantDisconnected(event.data);
		}
	}

	protected async processConferenceEnded(data: ConferenceEndedEventData): Promise<void> {
		try {
			await VideoConf.setStatus(data.name, VideoConferenceStatus.ENDED);
		} catch (err) {
			// The name may be an alias rather than a callId, and there is nothing to do with one here.
			logger.error({ msg: 'Failed to flag conference as ended', err });
		}
	}

	protected async processParticipantConnected(data: ParticipantStatusEventData): Promise<void> {
		const { destination_alias: conferenceUri, call_direction: direction } = data;
		if (!conferenceUri || direction !== 'in') {
			return;
		}

		const identification = this.getIdentificationFromAlias(conferenceUri);
		if (!identification) {
			return;
		}

		this.identifyParticipant(identification, data);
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
	 * so a participant without one is somebody who did not join through Rocket.Chat.
	 *
	 * Not awaited: Pexip is waiting for the acknowledgement.
	 */
	protected identifyParticipant(identification: string, data: ParticipantStatusEventData, leftAt?: Date): void {
		const { call_tag: uid, uuid: id, connect_time: connectTime } = data;
		if (!uid || !id) {
			return;
		}

		const participant = { id, connectedAt: fromPexipTime(connectTime), ...(leftAt && { leftAt }) };

		void this.getCallByIdentification(identification)
			.then((call) => call && VideoConf.recordProviderParticipant(call._id, uid, participant))
			.catch((err) => {
				logger.error({ msg: 'Failed to identify a call participant', err, identification, uid, participantId: id });
			});
	}
}
