import type { ILivechatBusinessHour } from '@rocket.chat/core-typings';
import { LivechatBusinessHourTypes } from '@rocket.chat/core-typings';
import { guessTimezone } from '@rocket.chat/tools';
import { ObjectId } from 'mongodb';

import { formatInUtc, getUtcOffset, getWeekDayTime } from './weekDayTime';

export const createDefaultBusinessHourRow = (): Omit<ILivechatBusinessHour, '_updatedAt'> => {
	const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
	const closedDays = ['Saturday', 'Sunday'];
	const timezoneName = guessTimezone();
	return {
		_id: new ObjectId().toHexString(),
		name: '',
		active: true,
		type: LivechatBusinessHourTypes.DEFAULT,
		ts: new Date(),
		workHours: days.map((day, index) => ({
			day,
			start: {
				time: '08:00',
				utc: {
					dayOfWeek: formatInUtc(getWeekDayTime(day, '08:00'), 'EEEE'),
					time: formatInUtc(getWeekDayTime(day, '08:00'), 'HH:mm'),
				},
				cron: {
					dayOfWeek: day,
					time: '08:00',
				},
			},
			finish: {
				time: '20:00',
				utc: {
					dayOfWeek: formatInUtc(getWeekDayTime(day, '20:00'), 'EEEE'),
					time: formatInUtc(getWeekDayTime(day, '20:00'), 'HH:mm'),
				},
				cron: {
					dayOfWeek: day,
					time: '20:00',
				},
			},
			code: index + 1,
			open: !closedDays.includes(day),
		})),
		timezone: {
			name: timezoneName,
			utc: getUtcOffset(timezoneName),
		},
	};
};
