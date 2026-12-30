import crypto from 'node:crypto';
import { once } from 'node:events';

import { License } from '@rocket.chat/license';
// import { Users } from '@rocket.chat/models';
import semver from 'semver';

import { Info } from '../../rocketchat.info';
import { describeMongoServer } from '../database/connection';
import { httpServer } from '../lib/http/httpServer';
import { showErrorBox, showSuccessBox, showWarningBox } from '../lib/logger/showBox';
import { getMongoInfo } from '../lib/utils/functions/getMongoInfo';
// import { i18n } from '../lib/i18n';
// import { isRunningMs } from '../lib/isRunningMs';
// import { sendMessagesToAdmins } from '../lib/sendMessagesToAdmins';
import { settings } from '../settings';

const exitIfNotBypassed = (ignore: string | undefined, errorCode = 1) => {
	if (typeof ignore === 'string' && ['yes', 'true'].includes(ignore.toLowerCase())) {
		return;
	}

	process.exit(errorCode);
};

const skipMongoDbDeprecationCheck =
	['yes', 'true'].includes(String(process.env.SKIP_MONGODEPRECATION_CHECK).toLowerCase()) ||
	process.env.TEST_MODE === 'true' ||
	process.env.TEST_MODE === 'api' ||
	process.env.NODE_ENV === 'development';
// const skipMongoDbDeprecationBanner = ['yes', 'true'].includes(String(process.env.SKIP_MONGODEPRECATION_BANNER).toLowerCase());

export const reportServerRunning = async (): Promise<void> => {
	const { mongoVersion, mongoStorageEngine } = await getMongoInfo();

	const desiredNodeVersion = semver.clean(Info.build.nodeVersion);
	const parsedSemVer = semver.parse(desiredNodeVersion);
	if (!parsedSemVer) {
		console.error('Failed to parse the Node.js version the server was built with');
		process.exit(1);
	}

	const desiredNodeVersionMajor = String(parsedSemVer.major);

	setTimeout(async () => {
		let msg: string | string[] = [
			`Rocket.Chat Version: ${Info.version}`,
			`     NodeJS Version: ${process.versions.node} - ${process.arch}`,
			`    MongoDB Version: ${mongoVersion}`,
			`     MongoDB Engine: ${mongoStorageEngine}`,
			...(process.env.NODE_ENV === 'development' ? [`     MongoDB Server: ${describeMongoServer()}`] : []),
			`           Platform: ${process.platform}`,
			`       Process Port: ${process.env.PORT}`,
			`           Site URL: ${settings.get<string>('Site_Url')}`,
			`    Hashed Site URL: ${License.getHashedWorkspaceUrl()}`,
			`    OpenSSL Version: ${process.versions.openssl}`,
			`      FIPS Provider: ${crypto.getFips() ? 'Enabled' : 'Disabled'}`,
		];

		if (Info.commit?.hash) {
			msg.push(`        Commit Hash: ${Info.commit.hash.substr(0, 10)}`);
		}

		if (Info.commit?.branch) {
			msg.push(`      Commit Branch: ${Info.commit.branch}`);
		}

		msg = msg.join('\n');

		if (!semver.satisfies(process.versions.node, desiredNodeVersionMajor)) {
			msg += [
				'',
				'',
				'YOUR CURRENT NODEJS VERSION IS NOT SUPPORTED,',
				`PLEASE UPGRADE / DOWNGRADE TO VERSION ${desiredNodeVersionMajor}.X.X`,
			].join('\n');
			showErrorBox('SERVER ERROR', msg);

			exitIfNotBypassed(process.env.BYPASS_NODEJS_VALIDATION);
		}

		const mongoSemver = semver.coerce(mongoVersion);

		if (!mongoSemver || semver.satisfies(mongoSemver, '<7.0.0')) {
			msg += ['', '', 'YOUR CURRENT MONGODB VERSION IS NOT SUPPORTED BY ROCKET.CHAT,', 'PLEASE UPGRADE TO VERSION 8.0 OR LATER'].join('\n');
			showErrorBox('SERVER ERROR', msg);

			exitIfNotBypassed(process.env.BYPASS_MONGO_VALIDATION);
		}

		if (process.env.NODE_ENV === 'development' && !httpServer.listening) {
			await once(httpServer, 'listening');
		}
		showSuccessBox('SERVER RUNNING', msg);

		// Deprecation
		if (!skipMongoDbDeprecationCheck && mongoSemver && semver.satisfies(mongoSemver, '<8.0.0')) {
			msg = [
				`DEPRECATED: MONGODB VERSION ${mongoVersion}.`,
				'SUPPORT FOR MONGODB <8.0 WILL BE REMOVED IN ROCKET.CHAT 9.0.0',
				'PLEASE UPGRADE MONGODB TO VERSION 8.0 OR GREATER',
			].join('\n');
			showWarningBox('DEPRECATION', msg);

			// const id = `mongodbDeprecation_${mongoVersion.replace(/[^0-9]/g, '_')}`;
			// const title = 'MongoDB_Deprecated';
			// const text = 'MongoDB_version_s_is_deprecated_please_upgrade_your_installation';
			// const link = 'https://go.rocket.chat/i/mongodb-deprecated';

			// if (!(await Users.bannerExistsById(id))) {
			// 	if (skipMongoDbDeprecationBanner || process.env.TEST_MODE) {
			// 		return;
			// 	}
			// 	sendMessagesToAdmins({
			// 		msgs: async ({ adminUser }) => [
			// 			{
			// 				msg: `*${i18n.t(title, adminUser.language)}*\n${i18n.t(text, { postProcess: 'sprintf', sprintf: [mongoVersion] }, adminUser.language)}\n${link}`,
			// 			},
			// 		],
			// 		banners: [
			// 			{
			// 				id,
			// 				priority: 100,
			// 				title,
			// 				text,
			// 				textArguments: [mongoVersion],
			// 				modifiers: ['danger'],
			// 				link,
			// 			},
			// 		],
			// 	});
			// }
		}
	}, 100);
};
