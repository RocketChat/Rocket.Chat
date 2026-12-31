import { LDAPEnterprise } from '@rocket.chat/core-services';
import type { IImportUser, ILDAPEntry, IUser } from '@rocket.chat/core-typings';
import { cronJobs } from '@rocket.chat/cron';
import { License } from '@rocket.chat/license';
import { Settings } from '@rocket.chat/models';
import { isValidCron } from 'cron-validator';

import { callbacks } from '../../../server/lib/callbacks';
import { settings } from '../../../server/settings';
import type { LDAPConnection } from '../lib/ldap/Connection';
import { LDAPEEManager } from '../lib/ldap/EEManager';
import { logger } from '../lib/ldap/Logger';
import { addSettings, ldapIntervalValuesToCronMap } from '../settings/ldap';

export const configureLdapEnterprise = async (): Promise<void> => {
	await License.onLicense('ldap-enterprise', async () => {
		await addSettings();

		// Configure background sync cronjob
		function configureBackgroundSync(jobName: string, enableSetting: string, intervalSetting: string, cb: () => void): () => Promise<void> {
			let lastSchedule: string;
			return async function addCronJobDebounced(): Promise<void> {
				if (settings.get('LDAP_Enable') !== true || settings.get(enableSetting) !== true) {
					if (await cronJobs.has(jobName)) {
						logger.info({ msg: 'Disabling LDAP Background Sync', jobName });
						await cronJobs.remove(jobName);
					}
					return;
				}

				const toCron = (interval: unknown): string | undefined => {
					if (typeof interval !== 'string') {
						return undefined;
					}
					return ldapIntervalValuesToCronMap[interval] ?? (isValidCron(interval) ? interval : undefined);
				};
				const schedule =
					toCron(settings.get<string>(intervalSetting)) ??
					toCron((await Settings.findOneById(intervalSetting))?.packageValue) ??
					ldapIntervalValuesToCronMap.every_24_hours;
				if (schedule) {
					if (schedule !== lastSchedule && (await cronJobs.has(jobName))) {
						await cronJobs.remove(jobName);
					}

					lastSchedule = schedule;
					logger.info({ msg: 'Enabling LDAP Background Sync', jobName });

					await cronJobs.add(jobName, schedule, cb);
				}
			};
		}

		const addCronJob = configureBackgroundSync('LDAP_Sync', 'LDAP_Background_Sync', 'LDAP_Background_Sync_Interval', () =>
			LDAPEnterprise.sync(),
		);
		const addAvatarCronJob = configureBackgroundSync(
			'LDAP_AvatarSync',
			'LDAP_Background_Sync_Avatars',
			'LDAP_Background_Sync_Avatars_Interval',
			() => LDAPEnterprise.syncAvatars(),
		);
		const addLogoutCronJob = configureBackgroundSync(
			'LDAP_AutoLogout',
			'LDAP_Sync_AutoLogout_Enabled',
			'LDAP_Sync_AutoLogout_Interval',
			() => LDAPEnterprise.syncLogout(),
		);

		const addAbacCronJob = configureBackgroundSync(
			'LDAP_AbacSync',
			'LDAP_Background_Sync_ABAC_Attributes',
			'LDAP_Background_Sync_ABAC_Attributes_Interval',
			() => LDAPEnterprise.syncAbacAttributes(),
		);

		settings.watchMultiple(['LDAP_Background_Sync', 'LDAP_Background_Sync_Interval'], addCronJob);
		settings.watchMultiple(['LDAP_Background_Sync_Avatars', 'LDAP_Background_Sync_Avatars_Interval'], addAvatarCronJob);
		settings.watchMultiple(['LDAP_Sync_AutoLogout_Enabled', 'LDAP_Sync_AutoLogout_Interval'], addLogoutCronJob);
		settings.watchMultiple(['LDAP_Background_Sync_ABAC_Attributes', 'LDAP_Background_Sync_ABAC_Attributes_Interval'], addAbacCronJob);

		settings.watch('LDAP_Enable', async () => {
			await addCronJob();
			await addAvatarCronJob();
			await addLogoutCronJob();
			await addAbacCronJob();
		});

		settings.watch<string>('LDAP_Groups_To_Rocket_Chat_Teams', (value) => {
			try {
				LDAPEEManager.validateLDAPTeamsMappingChanges(value);
			} catch (err) {
				logger.error({ err });
			}
		});

		settings.watch<string>('LDAP_ABAC_AttributeMap', (value) => {
			try {
				LDAPEEManager.validateLDAPABACAttributeMap(value);
			} catch (err) {
				logger.error({ err });
			}
		});

		callbacks.add(
			'mapLDAPUserData',
			(userData: IImportUser, ldapUser?: ILDAPEntry) => {
				if (!ldapUser) {
					return;
				}

				LDAPEEManager.copyCustomFields(ldapUser, userData);
				LDAPEEManager.copyActiveState(ldapUser, userData);
			},
			callbacks.priority.MEDIUM,
			'mapLDAPCustomFields',
		);

		callbacks.add(
			'onLDAPLogin',
			async ({ user, ldapUser, isNewUser }: { user: IUser; ldapUser: ILDAPEntry; isNewUser: boolean }, ldap?: LDAPConnection) => {
				if (!ldap) {
					return;
				}

				await LDAPEEManager.advancedSyncForUser(ldap, user, isNewUser, ldapUser.dn);
			},
			callbacks.priority.MEDIUM,
			'advancedLDAPSync',
		);
	});
};
