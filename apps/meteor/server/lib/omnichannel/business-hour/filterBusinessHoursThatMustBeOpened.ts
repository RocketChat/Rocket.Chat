import type { ILivechatBusinessHour } from '@rocket.chat/core-typings';
import { addMinutes, addWeeks, isAfter, isSameDay, subWeeks } from 'date-fns';

import { getWeekDayTime } from './weekDayTime';

export const filterBusinessHoursThatMustBeOpened = async (
	businessHours: Pick<ILivechatBusinessHour, '_id' | 'type' | 'active' | 'workHours'>[],
): Promise<Pick<ILivechatBusinessHour, '_id' | 'type'>[]> => {
	const currentTime = new Date();

	return businessHours
		.filter(
			(businessHour) =>
				businessHour.active &&
				businessHour.workHours
					.filter((hour) => hour.open)
					.some((hour) => {
						let localTimeStart = getWeekDayTime(hour.start.cron.dayOfWeek, hour.start.cron.time);
						let localTimeFinish = getWeekDayTime(hour.finish.cron.dayOfWeek, hour.finish.cron.time);

						// The range crosses the end of the week, as in Saturday 22:00 to Sunday 02:00
						if (isAfter(localTimeStart, localTimeFinish)) {
							if (isSameDay(currentTime, localTimeStart)) {
								localTimeFinish = addWeeks(localTimeFinish, 1);
							} else {
								localTimeStart = subWeeks(localTimeStart, 1);
							}
						}

						// Work hours are configured at minute granularity, so a window stays open until the end of its
						// `finish` minute. Treating `finish` as exclusive leaves consecutive daily windows disjoint:
						// a 00:00-23:59 business hour (the only way the UI can express "always open") would close
						// for the whole 23:59 minute, every day.
						const afterFinishMinute = addMinutes(localTimeFinish, 1);

						return currentTime >= localTimeStart && currentTime < afterFinishMinute;
					}),
		)
		.map((businessHour) => ({
			_id: businessHour._id,
			type: businessHour.type,
		}));
};
