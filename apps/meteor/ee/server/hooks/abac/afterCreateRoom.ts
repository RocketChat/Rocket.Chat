import { Abac } from '@rocket.chat/core-services';
import { Logger } from '@rocket.chat/logger';

import { callbacks } from '../../../../server/lib/callbacks';
import { afterCreateRoomCallback } from '../../../../server/lib/callbacks/afterCreateRoomCallback';
import { toAbacActor } from '../../lib/abac/toAbacActor';

const logger = new Logger('AbacRoomCreation');

afterCreateRoomCallback.add(
	async ({ owner, room: { _id, name, abacAttributes, securityLabels }, app }) => {
		if (!abacAttributes?.length) {
			return;
		}

		try {
			await Abac.auditRoomAttributesAtCreation({ _id, name, abacAttributes, securityLabels }, toAbacActor(owner), app);
		} catch (err) {
			logger.error({ msg: 'Failed to audit the ABAC attributes of a created room', rid: _id, err });
		}
	},
	callbacks.priority.LOW,
	'abac-audit-attributes-at-creation',
);
