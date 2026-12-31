import type { IAuditServerUserActor, ILivechatBusinessHour } from '@rocket.chat/core-typings';
import { ServerEvents, Settings } from '@rocket.chat/models';

import { SystemLogger } from '../../../../lib/logger/system';
import { notifyOnSettingChangedById } from '../../../../lib/notifyListener';
import { businessHourManager } from '../../../../lib/omnichannel/business-hour';
import { settings } from '../../../../settings';

export const LIVECHAT_ENABLE_BUSINESS_HOURS_SETTING = 'Livechat_enable_business_hours';

export type SetLivechatBusinessHoursEnabledResult = 'updated' | 'unchanged' | 'blocked' | 'not-found';

export async function findLivechatBusinessHour(id?: string, type?: string): Promise<Record<string, ILivechatBusinessHour>> {
	return {
		businessHour: (await businessHourManager.getBusinessHour(id, type)) as ILivechatBusinessHour,
	};
}

export async function setLivechatBusinessHoursEnabled(
	enabled: boolean,
	actor: Omit<IAuditServerUserActor, 'type'>,
): Promise<SetLivechatBusinessHoursEnabledResult> {
	const setting = await Settings.findOneById(LIVECHAT_ENABLE_BUSINESS_HOURS_SETTING, { projection: { value: 1, blocked: 1 } });
	if (!setting) {
		return 'not-found';
	}
	if (setting.blocked) {
		return 'blocked';
	}
	if (setting.value === enabled) {
		if (settings.get<boolean>(LIVECHAT_ENABLE_BUSINESS_HOURS_SETTING) !== enabled) {
			await notifyOnSettingChangedById(LIVECHAT_ENABLE_BUSINESS_HOURS_SETTING);
		}
		return 'unchanged';
	}

	const result = await Settings.updateValueById(LIVECHAT_ENABLE_BUSINESS_HOURS_SETTING, enabled);
	if (result?.modifiedCount) {
		void ServerEvents.createAuditServerEvent(
			'settings.changed',
			{
				id: LIVECHAT_ENABLE_BUSINESS_HOURS_SETTING,
				previous: setting.value,
				current: enabled,
			},
			{
				type: 'user',
				...actor,
			},
		).catch((err) => {
			SystemLogger.error({ msg: 'Failed to record business hours audit event', err });
		});
		await notifyOnSettingChangedById(LIVECHAT_ENABLE_BUSINESS_HOURS_SETTING);
		return 'updated';
	}

	const current = await Settings.findOneById(LIVECHAT_ENABLE_BUSINESS_HOURS_SETTING, { projection: { value: 1 } });
	if (!current) {
		return 'not-found';
	}
	if (current.value === enabled) {
		await notifyOnSettingChangedById(LIVECHAT_ENABLE_BUSINESS_HOURS_SETTING);
		return 'unchanged';
	}

	return 'blocked';
}
