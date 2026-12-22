import { cronJobs } from '@rocket.chat/cron';

import { loginHooks } from '../../auth/login/hooks';
import { callbacks } from '../../callbacks';
import { BusinessHourManager } from './BusinessHourManager';
import { DefaultBusinessHour } from './Default';
import { SingleBusinessHourBehavior } from './Single';

export const businessHourManager = new BusinessHourManager(cronJobs);

export const setupBusinessHours = async (): Promise<void> => {
	const { BusinessHourBehaviorClass } = await callbacks.run('on-business-hour-start', {
		BusinessHourBehaviorClass: SingleBusinessHourBehavior,
	});
	businessHourManager.registerBusinessHourBehavior(new BusinessHourBehaviorClass());
	businessHourManager.registerBusinessHourType(new DefaultBusinessHour());

	loginHooks.onLogin(({ user }) => {
		void (user?.roles?.includes('livechat-agent') && !user?.roles?.includes('bot') && businessHourManager.onLogin(user._id));
	});
};
