import type { ILivechatBusinessHour, IBusinessHourTimezone } from '@rocket.chat/core-typings';
import { LivechatBusinessHourTypes } from '@rocket.chat/core-typings';
import type { AgendaCronJobs } from '@rocket.chat/cron';
import { LivechatBusinessHours, LivechatDepartment, Users } from '@rocket.chat/models';
import moment from 'moment-timezone';

import { settings } from '../../../settings';
import { callbacks } from '../../callbacks';
import { notifyOnUserChange } from '../../notifyListener';
import { businessHourLogger } from '../logger';
import type { IBusinessHourBehavior, IBusinessHourType } from './AbstractBusinessHour';
import { closeBusinessHour } from './closeBusinessHour';

const CRON_EVERY_MIDNIGHT_EXPRESSION = '0 0 * * *';
const CRON_DAYLIGHT_JOB_NAME = 'livechat-business-hour-daylight-saving-time-verifier';
const WORK_HOURS_JOB_NAME_PATTERN = /^(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)\/\d{2}:\d{2}\/(open|close)$/;

type WorkHoursCronJob = {
	name: string;
	schedule: string;
	callback: () => Promise<void>;
};

const toWorkHoursCronJob = (
	day: string,
	hour: string,
	type: 'open' | 'close',
	callback: (day: string, hour: string) => Promise<void>,
): WorkHoursCronJob => {
	const time = moment(hour, 'HH:mm').day(day);
	return {
		name: `${time.format('dddd')}/${time.format('HH:mm')}/${type}`,
		schedule: `${time.minutes()} ${time.hours()} * * ${time.day()}`,
		callback: () => callback(day, hour),
	};
};

const haveSameNames = (a: WorkHoursCronJob[], b: WorkHoursCronJob[]): boolean => {
	const namesOfB = new Set(b.map(({ name }) => name));
	const namesOfA = new Set(a.map(({ name }) => name));
	return namesOfA.size === namesOfB.size && [...namesOfA].every((name) => namesOfB.has(name));
};

export class BusinessHourManager {
	private types: Map<string, IBusinessHourType> = new Map();

	private behavior: IBusinessHourBehavior;

	private cronJobs: AgendaCronJobs;

	constructor(cronJobs: AgendaCronJobs) {
		this.cronJobs = cronJobs;
		this.openWorkHoursCallback = this.openWorkHoursCallback.bind(this);
		this.closeWorkHoursCallback = this.closeWorkHoursCallback.bind(this);
	}

	async startManager(): Promise<void> {
		await this.createCronJobsForWorkHours();
		this.setupCallbacks();
		await this.cleanupDisabledDepartmentReferences();
		await this.behavior.onStartBusinessHours();
		void this.startDaylightSavingTimeVerifier();
		void this.registerDaylightSavingTimeCronJob();
	}

	async stopManager(): Promise<void> {
		await this.removeCronJobs();
		this.removeCallbacks();
		await this.behavior.onDisableBusinessHours();
		await this.cronJobs.remove(CRON_DAYLIGHT_JOB_NAME);
	}

	async restartManager(): Promise<void> {
		await this.stopManager();
		await this.startManager();
	}

	async cleanupDisabledDepartmentReferences(): Promise<void> {
		// Get business hours with departments enabled and disabled
		const bhWithDepartments = await LivechatDepartment.getBusinessHoursWithDepartmentStatuses();

		if (!bhWithDepartments.length) {
			// If there are no bh, skip
			return;
		}

		for (const { _id: businessHourId, validDepartments, invalidDepartments } of bhWithDepartments) {
			if (!invalidDepartments.length) {
				continue;
			}

			// If there are no enabled departments, close the business hour
			const allDepsAreDisabled = validDepartments.length === 0 && invalidDepartments.length > 0;
			if (allDepsAreDisabled) {
				const businessHour = await this.getBusinessHour(businessHourId, LivechatBusinessHourTypes.CUSTOM);
				if (!businessHour) {
					continue;
				}
				await closeBusinessHour(businessHour);
			}

			// Remove business hour from disabled departments
			await LivechatDepartment.removeBusinessHourFromDepartmentsByIdsAndBusinessHourId(invalidDepartments, businessHourId);
		}
	}

	async allowAgentChangeServiceStatus(agentId: string): Promise<boolean> {
		if (!settings.get('Livechat_enable_business_hours')) {
			return true;
		}
		return this.behavior.allowAgentChangeServiceStatus(agentId);
	}

	registerBusinessHourType(businessHourType: IBusinessHourType): void {
		this.types.set(businessHourType.name, businessHourType);
	}

	registerBusinessHourBehavior(behavior: IBusinessHourBehavior): void {
		this.behavior = behavior;
	}

	async getBusinessHour(id?: string, type?: string): Promise<ILivechatBusinessHour | null> {
		const businessHourType = this.getBusinessHourType((type as string) || LivechatBusinessHourTypes.DEFAULT);
		if (!businessHourType) {
			return null;
		}
		return businessHourType.getBusinessHour(id);
	}

	async saveBusinessHour(businessHourData: ILivechatBusinessHour): Promise<void> {
		const type = this.getBusinessHourType(businessHourData.type || LivechatBusinessHourTypes.DEFAULT) as IBusinessHourType;
		const saved = await type.saveBusinessHour(businessHourData);
		if (!settings.get('Livechat_enable_business_hours')) {
			return;
		}
		await this.behavior.afterSaveBusinessHours(saved);
		await this.createCronJobsForWorkHours();
	}

	async removeBusinessHourByIdAndType(id: string, type: string): Promise<void> {
		const businessHourType = this.getBusinessHourType(type) as IBusinessHourType;
		await businessHourType.removeBusinessHourById(id);
		if (!settings.get('Livechat_enable_business_hours')) {
			return;
		}
		await this.createCronJobsForWorkHours();
	}

	async onLogin(agentId: string): Promise<any> {
		if (!settings.get('Livechat_enable_business_hours')) {
			return this.behavior.changeAgentActiveStatus(agentId, 'available');
		}

		const result = await Users.setLivechatStatusActiveBasedOnBusinessHours(agentId);
		if (result.updatedCount > 0) {
			void notifyOnUserChange({ clientAction: 'updated', id: agentId, diff: { statusLivechat: 'available ' } });
		}

		return result;
	}

	async restartCronJobsIfNecessary(): Promise<void> {
		if (!settings.get('Livechat_enable_business_hours')) {
			return;
		}

		await this.createCronJobsForWorkHours();
	}

	private setupCallbacks(): void {
		callbacks.add(
			'livechat.removeAgentDepartment',
			this.behavior.onRemoveAgentFromDepartment.bind(this),
			callbacks.priority.HIGH,
			'business-hour-livechat-on-remove-agent-department',
		);
		callbacks.add(
			'livechat.afterRemoveDepartment',
			this.behavior.onRemoveDepartment.bind(this),
			callbacks.priority.HIGH,
			'business-hour-livechat-after-remove-department',
		);
		callbacks.add(
			'livechat.saveAgentDepartment',
			this.behavior.onAddAgentToDepartment.bind(this),
			callbacks.priority.HIGH,
			'business-hour-livechat-on-save-agent-department',
		);
		callbacks.add(
			'livechat.afterDepartmentDisabled',
			this.behavior.onDepartmentDisabled.bind(this),
			callbacks.priority.HIGH,
			'business-hour-livechat-on-department-disabled',
		);
		callbacks.add(
			'livechat.afterDepartmentArchived',
			this.behavior.onDepartmentArchived.bind(this),
			callbacks.priority.HIGH,
			'business-hour-livechat-on-department-archived',
		);
		callbacks.add(
			'livechat.onNewAgentCreated',
			this.behavior.onNewAgentCreated.bind(this),
			callbacks.priority.HIGH,
			'business-hour-livechat-on-agent-created',
		);
	}

	private removeCallbacks(): void {
		callbacks.remove('livechat.removeAgentDepartment', 'business-hour-livechat-on-remove-agent-department');
		callbacks.remove('livechat.afterRemoveDepartment', 'business-hour-livechat-after-remove-department');
		callbacks.remove('livechat.saveAgentDepartment', 'business-hour-livechat-on-save-agent-department');
		callbacks.remove('livechat.afterDepartmentDisabled', 'business-hour-livechat-on-department-disabled');
		callbacks.remove('livechat.afterDepartmentArchived', 'business-hour-livechat-on-department-archived');
		callbacks.remove('livechat.onNewAgentCreated', 'business-hour-livechat-on-agent-created');
	}

	private async createCronJobsForWorkHours(): Promise<void> {
		let jobs = await this.findWorkHoursCronJobs();

		for (;;) {
			await Promise.all(jobs.map(({ name, schedule, callback }) => this.cronJobs.add(name, schedule, callback)));
			await this.removeCronJobs(jobs.map(({ name }) => name));

			if (!settings.get('Livechat_enable_business_hours')) {
				await this.removeCronJobs();
				return;
			}

			const current = await this.findWorkHoursCronJobs();
			if (haveSameNames(current, jobs)) {
				return;
			}
			jobs = current;
		}
	}

	private async findWorkHoursCronJobs(): Promise<WorkHoursCronJob[]> {
		const [workHours] = await this.behavior.findHoursToCreateJobs();
		if (!workHours) {
			return [];
		}

		return [
			...workHours.start.flatMap(({ day, times }) =>
				times.map((hour) => toWorkHoursCronJob(day, hour, 'open', this.openWorkHoursCallback)),
			),
			...workHours.finish.flatMap(({ day, times }) =>
				times.map((hour) => toWorkHoursCronJob(day, hour, 'close', this.closeWorkHoursCallback)),
			),
		];
	}

	private async openWorkHoursCallback(day: string, hour: string): Promise<void> {
		try {
			return await this.behavior.openBusinessHoursByDayAndHour(day, hour);
		} catch (err) {
			businessHourLogger.error({ msg: 'Error while opening business hours', err });
			throw err;
		}
	}

	private async closeWorkHoursCallback(day: string, hour: string): Promise<void> {
		try {
			return await this.behavior.closeBusinessHoursByDayAndHour(day, hour);
		} catch (err) {
			businessHourLogger.error({ msg: 'Error while closing business hours', err });
			throw err;
		}
	}

	private getBusinessHourType(type: string): IBusinessHourType | undefined {
		return this.types.get(type);
	}

	private async removeCronJobs(except: string[] = []): Promise<void> {
		await this.cronJobs.removeByNamePattern(WORK_HOURS_JOB_NAME_PATTERN, except);
	}

	hasDaylightSavingTimeChanged(timezone: IBusinessHourTimezone): boolean {
		const now = moment().utc().tz(timezone.name);
		const currentUTC = now.format('Z');
		const existingTimezoneUTC = moment(timezone.utc, 'Z').utc().tz(timezone.name);
		const DSTHasChanged = !moment(currentUTC, 'Z').utc().tz(timezone.name).isSame(existingTimezoneUTC);

		return currentUTC !== timezone.utc && DSTHasChanged;
	}

	async registerDaylightSavingTimeCronJob(): Promise<void> {
		await this.cronJobs.add(CRON_DAYLIGHT_JOB_NAME, CRON_EVERY_MIDNIGHT_EXPRESSION, this.startDaylightSavingTimeVerifier.bind(this));
	}

	async startDaylightSavingTimeVerifier(): Promise<void> {
		const activeBusinessHours = await LivechatBusinessHours.findActiveBusinessHours();
		const timezonesNeedingAdjustment = activeBusinessHours.filter(
			({ timezone }) => timezone && this.hasDaylightSavingTimeChanged(timezone),
		);
		if (timezonesNeedingAdjustment.length === 0) {
			return;
		}
		const result = await Promise.allSettled(
			timezonesNeedingAdjustment.flatMap((businessHour) => {
				const businessHourType = this.getBusinessHourType(businessHour.type);
				if (!businessHourType) {
					return [];
				}

				return [
					businessHourType.saveBusinessHour({
						...businessHour,
						timezoneName: businessHour.timezone.name,
						workHours: businessHour.workHours.map((hour) => ({ ...hour, start: hour.start.time, finish: hour.finish.time })) as Record<
							string,
							any
						>[],
					} as ILivechatBusinessHour & { timezoneName: string }),
				];
			}),
		);
		const failed = result.filter((r) => r.status === 'rejected');
		if (failed.length > 0) {
			failed.forEach((error: any) => {
				businessHourLogger.error({ msg: 'Failed to update business hours with new timezone', err: error });
			});
		}

		await this.createCronJobsForWorkHours();
	}
}
