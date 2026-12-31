import type { IOmnichannelRoom, IMessage, IBusinessHourWorkHour, ILivechatDepartment } from '@rocket.chat/core-typings';
import { isOmnichannelRoom } from '@rocket.chat/core-typings';
import { LivechatBusinessHours, LivechatDepartment, Messages, LivechatRooms } from '@rocket.chat/models';
import { differenceInSeconds, isAfter, isBefore } from 'date-fns';

import { callbacks } from '../../lib/callbacks';
import { businessHourManager } from '../../lib/omnichannel/business-hour';
import { formatInUtc } from '../../lib/omnichannel/business-hour/weekDayTime';
import type { CloseRoomParams } from '../../lib/omnichannel/localTypes';
import { settings } from '../../settings';

const DAY_IN_MS = 24 * 60 * 60 * 1000;

export const getSecondsWhenOfficeHoursIsDisabled = (room: IOmnichannelRoom, agentLastMessage: IMessage) =>
	differenceInSeconds(new Date(room.closedAt || new Date()), new Date(agentLastMessage.ts));

export const parseDays = (
	acc: Record<string, { start: { day: string; time: string }; finish: { day: string; time: string }; open: boolean }>,
	day: IBusinessHourWorkHour,
) => {
	acc[day.day] = {
		start: { day: day.start.utc.dayOfWeek, time: day.start.utc.time },
		finish: { day: day.finish.utc.dayOfWeek, time: day.finish.utc.time },
		open: day.open,
	};
	return acc;
};

export const getSecondsSinceLastAgentResponse = async (room: IOmnichannelRoom, agentLastMessage: IMessage) => {
	if (!settings.get('Livechat_enable_business_hours')) {
		return getSecondsWhenOfficeHoursIsDisabled(room, agentLastMessage);
	}
	let officeDays;
	const department = room.departmentId
		? await LivechatDepartment.findOneById<Pick<ILivechatDepartment, 'businessHourId'>>(room.departmentId, {
				projection: { businessHourId: 1 },
			})
		: null;
	if (department?.businessHourId) {
		const businessHour = await LivechatBusinessHours.findOneById(department.businessHourId);
		if (!businessHour) {
			return getSecondsWhenOfficeHoursIsDisabled(room, agentLastMessage);
		}

		officeDays = (await businessHourManager.getBusinessHour(businessHour._id, businessHour.type))?.workHours.reduce(parseDays, {});
	} else {
		officeDays = (await businessHourManager.getBusinessHour())?.workHours.reduce(parseDays, {});
	}

	// Empty object we assume invalid config
	if (!officeDays || !Object.keys(officeDays).length) {
		return getSecondsWhenOfficeHoursIsDisabled(room, agentLastMessage);
	}

	let totalSeconds = 0;
	const endOfConversation = new Date(room.closedAt || new Date());
	const startOfInactivity = new Date(agentLastMessage.ts);
	const daysOfInactivity = Math.floor(endOfConversation.getTime() / DAY_IN_MS) - Math.floor(startOfInactivity.getTime() / DAY_IN_MS);
	const inactivityDay = new Date(agentLastMessage.ts);

	for (let index = 0; index <= daysOfInactivity; index++) {
		const today = formatInUtc(inactivityDay, 'EEEE');
		const officeDay = officeDays[today];

		if (!officeDay) {
			inactivityDay.setUTCDate(inactivityDay.getUTCDate() + 1);
			continue;
		}

		if (!officeDay.open) {
			inactivityDay.setUTCDate(inactivityDay.getUTCDate() + 1);
			continue;
		}

		if (!officeDay?.start?.time || !officeDay?.finish?.time) {
			inactivityDay.setUTCDate(inactivityDay.getUTCDate() + 1);
			continue;
		}

		const [officeStartHour, officeStartMinute] = officeDay.start.time.split(':');
		const [officeCloseHour, officeCloseMinute] = officeDay.finish.time.split(':');
		// We should only take in consideration the time where the office is open and the conversation was inactive
		const todayStartOfficeHours = new Date(inactivityDay);
		todayStartOfficeHours.setUTCHours(parseInt(officeStartHour, 10), parseInt(officeStartMinute, 10));
		const todayEndOfficeHours = new Date(inactivityDay);
		todayEndOfficeHours.setUTCHours(parseInt(officeCloseHour, 10), parseInt(officeCloseMinute, 10));

		// 1: Room was inactive the whole day, we add the whole time BH is inactive
		if (isBefore(startOfInactivity, todayStartOfficeHours) && isAfter(endOfConversation, todayEndOfficeHours)) {
			totalSeconds += differenceInSeconds(todayEndOfficeHours, todayStartOfficeHours);
		}

		// 2: Room was inactive before start but was closed before end of BH, we add the inactive time
		if (isBefore(startOfInactivity, todayStartOfficeHours) && isBefore(endOfConversation, todayEndOfficeHours)) {
			totalSeconds += differenceInSeconds(endOfConversation, todayStartOfficeHours);
		}

		// 3: Room was inactive after start and ended after end of BH, we add the inactive time
		if (isAfter(startOfInactivity, todayStartOfficeHours) && isAfter(endOfConversation, todayEndOfficeHours)) {
			totalSeconds += differenceInSeconds(todayEndOfficeHours, startOfInactivity);
		}

		// 4: Room was inactive after start and before end of BH, we add the inactive time
		if (isAfter(startOfInactivity, todayStartOfficeHours) && isBefore(endOfConversation, todayEndOfficeHours)) {
			totalSeconds += differenceInSeconds(endOfConversation, startOfInactivity);
		}

		inactivityDay.setUTCDate(inactivityDay.getUTCDate() + 1);
	}
	return totalSeconds;
};

export const onCloseRoom = async (params: { room: IOmnichannelRoom; options: CloseRoomParams['options'] }) => {
	const { room } = params;

	if (!isOmnichannelRoom(room)) {
		return params;
	}

	const closedByAgent = room.closer !== 'visitor';
	const wasTheLastMessageSentByAgent = room.lastMessage && !room.lastMessage.token;
	if (!closedByAgent || !wasTheLastMessageSentByAgent) {
		return params;
	}

	if (!room.v?.lastMessageTs) {
		return params;
	}

	const agentLastMessage = await Messages.findAgentLastMessageByVisitorLastMessageTs(room._id, room.v.lastMessageTs);
	if (!agentLastMessage) {
		return params;
	}
	const secondsSinceLastAgentResponse = await getSecondsSinceLastAgentResponse(room, agentLastMessage);
	await LivechatRooms.setVisitorInactivityInSecondsById(room._id, secondsSinceLastAgentResponse);

	return params;
};

callbacks.add('livechat.closeRoom', onCloseRoom, callbacks.priority.HIGH, 'process-room-abandonment');
