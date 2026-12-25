import { createPrivateKey } from 'node:crypto';

import { ClientSafeError } from '@rocket.chat/core-services';
import { LoginServiceConfiguration, Users } from '@rocket.chat/models';
import express from 'express';
import { Accounts } from 'meteor/accounts-base';
import passport from 'passport';
import { Strategy as AppleStrategy } from 'passport-apple';
import type { Profile } from 'passport-apple';

import { oAuthRouter } from '../../../configuration/configurePassport';
import { settings } from '../../../settings';
import { updateOrCreateUserFromExternalService } from '../../auth/updateOrCreateUserFromExternalService';
import { SystemLogger } from '../../logger/system';
import { notifyOnLoginServiceConfigurationChanged, notifyOnLoginServiceConfigurationChangedByService } from '../../notifyListener';
import { allowPassportOAuthMiddleware } from '../../oauth/allowPassportOAuthMiddleware';
import { ensureServiceIdIndex } from '../../oauth/ensureServiceIdIndex';
import { passportOAuthCallback } from '../../oauth/passportOAuthCallback';
import { removeOAuthRoutes } from '../../oauth/removeOAuthRoutes';
import { handleIdentityToken } from './handleIdentityToken';

type RequestWithAppleProfile = {
	appleProfile?: {
		name?: {
			firstName?: string;
			middleName?: string;
			lastName?: string;
		};
	};
};

function isRequestWithAppleProfile(req: object): req is RequestWithAppleProfile {
	if (
		'appleProfile' in req &&
		req.appleProfile &&
		typeof req.appleProfile === 'object' &&
		'name' in req.appleProfile &&
		req.appleProfile.name &&
		typeof req.appleProfile.name === 'object'
	) {
		return true;
	}
	return false;
}

const isValidPrivateKey = (key: string): boolean => {
	try {
		createPrivateKey({ key, format: 'pem' });
		return true;
	} catch {
		return false;
	}
};

// Keeps the Apple login service listed whenever Apple login is enabled, so the mobile apps can still sign in natively
// with an identity token; the web button is only shown once the web flow is fully configured.
const hideAppleWebButton = async () => {
	await LoginServiceConfiguration.createOrUpdateService('apple', {
		showButton: false,
		enabled: settings.get('Accounts_OAuth_Apple'),
	});
	void notifyOnLoginServiceConfigurationChangedByService('apple');
};

export const configureAppleOAuth = (): void => {
	settings.watchMultiple(
		[
			'Accounts_OAuth_Apple',
			'Accounts_OAuth_Apple_id',
			'Accounts_OAuth_Apple_secretKey',
			'Accounts_OAuth_Apple_iss',
			'Accounts_OAuth_Apple_kid',
		],
		async ([enabled, clientId, serverSecret, iss, kid]) => {
			passport.unuse('apple');
			removeOAuthRoutes('apple');

			if (!enabled) {
				const service = await LoginServiceConfiguration.removeByService('apple');
				if (service) {
					void notifyOnLoginServiceConfigurationChanged({ _id: service._id }, 'removed');
				}
				return;
			}

			void ensureServiceIdIndex('apple');

			const [normalizedClientId, normalizedServerSecret, normalizedIss, normalizedKid] = [clientId, serverSecret, iss, kid].map((value) =>
				typeof value === 'string' ? value.trim() : '',
			);

			if (![normalizedClientId, normalizedServerSecret, normalizedIss, normalizedKid].every(Boolean)) {
				await hideAppleWebButton();
				return;
			}

			const privateKeyString = normalizedServerSecret.replace(/\\n/g, '\n');

			if (!isValidPrivateKey(privateKeyString)) {
				SystemLogger.error({ msg: 'Failed to configure Apple OAuth service: invalid private key' });
				await hideAppleWebButton();
				return;
			}

			passport.use(
				'apple',

				new AppleStrategy(
					{
						clientID: normalizedClientId,
						teamID: normalizedIss,
						keyID: normalizedKid,
						privateKeyString,
						callbackURL: `${settings.get<string>('Site_Url').replace(/\/$/, '')}/_oauth/apple`,
						scope: ['name', 'email'],
						passReqToCallback: true,
						state: false,
					},
					async (req, accessToken: string, refreshToken: string, idToken: string, _profile: Profile, done) => {
						try {
							const serviceData = await handleIdentityToken(idToken, normalizedClientId);

							if (isRequestWithAppleProfile(req)) {
								const appleName = req.appleProfile?.name;
								serviceData.name = [appleName?.firstName, appleName?.middleName, appleName?.lastName].filter(Boolean).join(' ');
							}

							const user = await updateOrCreateUserFromExternalService(
								'apple',
								{
									accessToken,
									refreshToken,
									...serviceData,
								},
								{},
							);

							if (!user?.userId || typeof user?.userId !== 'string') {
								return done(new Error('User not found'));
							}

							const userFromDB = await Users.findOneById(user.userId);

							if (!userFromDB) {
								return done(new Error('User not found'));
							}

							return done(null, userFromDB);
						} catch (error: any) {
							done(error);
							return {
								type: 'apple',
								error: new ClientSafeError(Accounts.LoginCancelledError.numericError, error.message),
							};
						}
					},
				),
			);

			const callbackHandler = [
				allowPassportOAuthMiddleware('apple'),
				express.urlencoded({ extended: true }),
				passport.authenticate('apple', { failWithError: true, session: true, keepSessionInfo: true }),
				passportOAuthCallback(settings.get<string>('Site_Url').replace(/\/$/, '')),
			];

			oAuthRouter.get(
				'/oauth/apple',
				allowPassportOAuthMiddleware('apple'),
				(req, _res, next) => {
					const { loginClient } = req.query;
					if (loginClient === 'mobile' || loginClient === 'desktop') {
						req.session.loginClient = loginClient;
						req.session.save(() => {
							next();
						});
					} else {
						//delete stale value from previous sessions if any
						delete req.session.loginClient;
						next();
					}
				},
				passport.authenticate('apple', {
					scope: ['name', 'email'],
				}),
			);

			oAuthRouter
				.route('/_oauth/apple')
				.post(...callbackHandler)
				.get(...callbackHandler);

			await LoginServiceConfiguration.createOrUpdateService('apple', {
				showButton: true,
				enabled: settings.get('Accounts_OAuth_Apple'),
				loginStyle: 'popup',
				clientId: normalizedClientId,
				buttonColor: '#000',
				buttonLabelColor: '#FFF',
			});
			void notifyOnLoginServiceConfigurationChangedByService('apple');
		},
	);
};
