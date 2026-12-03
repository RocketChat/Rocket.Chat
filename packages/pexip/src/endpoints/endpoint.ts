import type { VideoConference } from '@rocket.chat/core-typings';
import { VideoConference as VideoConferenceModel } from '@rocket.chat/models';

import type { Pexip } from '../Pexip';

export class PexipEndpoint {
	constructor(public readonly pexip: Pexip) {
		//
	}

	/** The conference identification out of an alias, which Pexip may give as a bare string or a SIP URI. */
	protected getIdentificationFromAlias(alias: string): string {
		if (!alias.startsWith('sip:') || !alias.includes('@')) {
			return alias;
		}

		return alias.substring(0, alias.indexOf('@')).replace('sip:', '');
	}

	/** The conference an identification stands for. */
	protected async getCallByIdentification(identification: string): Promise<VideoConference | null> {
		return VideoConferenceModel.findOneById(identification);
	}
}
