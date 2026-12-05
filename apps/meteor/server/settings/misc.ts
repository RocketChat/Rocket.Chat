import crypto from 'node:crypto';

import { Logger } from '@rocket.chat/logger';
import { Settings } from '@rocket.chat/models';

import { settingsRegistry, settings } from '.';
import { updateAuditedBySystem } from './lib/auditedSettingUpdates';
import { notifyOnSettingChangedById } from '../lib/notifyListener';

const logger = new Logger('FingerPrint');

const generateFingerprint = function () {
	const siteUrl = settings.get<string>('Site_Url');
	const dbConnectionString = process.env.MONGO_URL;

	const fingerprint = `${siteUrl}${dbConnectionString}`;
	return crypto.createHash('sha256').update(fingerprint).digest('base64');
};

const updateFingerprint = async function (fingerprint: string, verified: boolean, emit = true) {
	const auditedSettingBySystem = updateAuditedBySystem({
		reason: 'updateFingerprint',
	});
	// No need to call ws listener because current function is called on startup
	await Promise.all([
		auditedSettingBySystem(Settings.updateValueById, 'Deployment_FingerPrint_Hash', fingerprint),
		auditedSettingBySystem(Settings.updateValueById, 'Deployment_FingerPrint_Verified', verified),
	]);

	if (emit) {
		void notifyOnSettingChangedById('Deployment_FingerPrint_Hash');
		void notifyOnSettingChangedById('Deployment_FingerPrint_Verified');
	}
};

export const verifyFingerPrint = async function (emit = true) {
	const DeploymentFingerPrintRecordHash = await Settings.getValueById('Deployment_FingerPrint_Hash');

	const fingerprint = generateFingerprint();

	if (!DeploymentFingerPrintRecordHash) {
		logger.info({ msg: 'Generating fingerprint for the first time', fingerprint });
		await updateFingerprint(fingerprint, true, emit);
		return;
	}

	if (DeploymentFingerPrintRecordHash === fingerprint) {
		return;
	}

	if (process.env.AUTO_ACCEPT_FINGERPRINT === 'true') {
		logger.info({ msg: 'Updating fingerprint as AUTO_ACCEPT_FINGERPRINT is true', fingerprint });
		await updateFingerprint(fingerprint, true, emit);
		return;
	}

	logger.warn({ msg: 'Updating fingerprint as pending for admin verification', fingerprint });
	await updateFingerprint(fingerprint, false, emit);
};

// Insert server unique id if it doesn't exist
export const createMiscSettings = async () => {
	await settingsRegistry.add('uniqueID', process.env.DEPLOYMENT_ID || crypto.randomUUID(), {
		public: true,
	});

	await settingsRegistry.add('Deployment_FingerPrint_Hash', '', {
		public: false,
		readonly: true,
	});

	await settingsRegistry.add('Deployment_FingerPrint_Verified', true, {
		type: 'boolean',
		public: true,
		readonly: true,
	});

	await verifyFingerPrint(false);

	await settingsRegistry.add('Initial_Channel_Created', false, {
		type: 'boolean',
		hidden: true,
	});

	// Records that a security policy was ever activated, so it must keep its value whatever the licence holds
	await settingsRegistry.add('ABAC_Security_Labels_In_Use', false, {
		type: 'boolean',
		hidden: true,
	});
};
