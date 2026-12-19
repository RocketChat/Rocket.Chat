import crypto from 'node:crypto';

import { Logger } from '@rocket.chat/logger';
import { Settings } from '@rocket.chat/models';

import { settingsRegistry, settings } from '.';
import { notifyOnSettingChangedById } from '../lib/notifyListener';
import { getRootUrl } from '../lib/rootUrl';
import { updateAuditedBySystem } from './lib/auditedSettingUpdates';

const logger = new Logger('FingerPrint');

const generateFingerprint = function () {
	// On a fresh install Site_Url may not be registered yet when the fingerprint is first
	// generated; its default value is ROOT_URL, so fall back to that instead of hashing
	// the string "undefined" and flagging a change on the first restart.
	const siteUrl = settings.get<string>('Site_Url') ?? getRootUrl();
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
};
