import { ServiceClassInternal } from '@rocket.chat/core-services';
import type { IOmnichannelService } from '@rocket.chat/core-services';
import type { AtLeast, IOmnichannelQueue, IOmnichannelRoom } from '@rocket.chat/core-typings';
import { License } from '@rocket.chat/license';

import { notifyAgentStatusChanged } from '../../lib/omnichannel/omni-users';
import { RoutingManager } from '../../lib/omnichannel/RoutingManager';
import { settings } from '../../settings';
import { queueLogger } from './logger';
import { OmnichannelQueue } from './queue';

export class OmnichannelService extends ServiceClassInternal implements IOmnichannelService {
	protected name = 'omnichannel';

	private queueWorker: IOmnichannelQueue;

	constructor() {
		super();
		this.queueWorker = new OmnichannelQueue();
	}

	override async created() {
		this.onEvent('presence.status', async ({ user }): Promise<void> => {
			if (!user?._id) {
				return;
			}
			const hasRole = user.roles.some((role) => ['livechat-manager', 'livechat-monitor', 'livechat-agent'].includes(role));
			if (hasRole) {
				// TODO change `Livechat.notifyAgentStatusChanged` to a service call
				await notifyAgentStatusChanged(user._id, user.status);
			}
		});
	}

	override async started() {
		settings.watchMultiple(['Livechat_enabled', 'Livechat_Routing_Method'], () => {
			void this.updateQueueState();
		});

		License.onLimitReached('monthlyActiveContacts', async (): Promise<void> => {
			if (this.queueWorker.isRunning()) {
				await this.queueWorker.stop();
			}
		});

		License.onValidateLicense(async (): Promise<void> => {
			if (RoutingManager.isMethodSet()) {
				await this.updateQueueState();
			}
		});

		// NOTE: When there's no license or license is invalid, we fallback to CE behavior
		// CE behavior means there's no MAC limit, so we start the queue
		License.onInvalidateLicense(async (): Promise<void> => {
			if (this.queueWorker.isRunning()) {
				await this.updateQueueState();
			}
		});
	}

	private async updateQueueState(): Promise<void> {
		try {
			await this.queueWorker.shouldStart();
		} catch (err) {
			queueLogger.error({ msg: 'Failed to start or stop the Omnichannel queue', err });
		}
	}

	async isWithinMACLimit(room: AtLeast<IOmnichannelRoom, 'v'>): Promise<boolean> {
		const currentMonth = new Date().toISOString().slice(0, 7);
		return room.v?.activity?.includes(currentMonth) || !(await License.shouldPreventAction('monthlyActiveContacts'));
	}
}
