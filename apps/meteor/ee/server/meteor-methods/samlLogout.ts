import { ClientSafeError } from '@rocket.chat/core-services';
import type { ServerMethods } from '@rocket.chat/ddp-client';
import { License } from '@rocket.chat/license';
import { Users } from '@rocket.chat/models';

import { methodDeprecationLogger } from '../../../server/lib/deprecationWarningLogger';
import { registerMethods } from '../../../server/lib/methods/invokeMethod';
import type { IServiceProviderOptions } from '../lib/saml/definition/IServiceProviderOptions';
import { SAMLServiceProvider } from '../lib/saml/lib/ServiceProvider';
import { SAMLUtils } from '../lib/saml/lib/Utils';

/**
 * Fetch SAML provider configs for given 'provider'.
 */
function getSamlServiceProviderOptions(provider: string): IServiceProviderOptions {
	if (!provider) {
		throw new ClientSafeError('no-saml-provider', 'SAML internal error', {
			method: 'getSamlServiceProviderOptions',
		});
	}

	const providers = SAMLUtils.serviceProviders;

	const samlProvider = function (element: IServiceProviderOptions): boolean {
		return element.provider === provider;
	};

	return providers.filter(samlProvider)[0];
}

declare module '@rocket.chat/ddp-client' {
	interface ServerMethods {
		samlLogout(provider: string): string | undefined;
	}
}

registerMethods<ServerMethods>({
	async samlLogout(provider: string) {
		methodDeprecationLogger.method('samlLogout', '10.0.0', '/v1/saml.logout');
		if (!License.hasModule('saml-enterprise')) {
			throw new ClientSafeError('error-action-not-allowed', 'This is an enterprise feature', { method: 'samlLogout' });
		}

		const { userId } = this;
		// Make sure the user is logged in before we initiate SAML Logout
		if (!userId) {
			throw new ClientSafeError('error-unauthenticated', 'Unauthenticated', { method: 'samlLogout' });
		}
		const providerConfig = getSamlServiceProviderOptions(provider);

		SAMLUtils.log({ msg: 'Logout request', providerConfig });
		// This query should respect upcoming array of SAML logins
		const user = await Users.getSAMLByIdAndSAMLProvider(userId, provider);
		if (!user?.services?.saml) {
			return;
		}

		const { nameID, idpSession } = user.services.saml;
		SAMLUtils.log({ msg: `NameID for user ${this.userId} found`, nameID });

		const _saml = new SAMLServiceProvider(providerConfig);

		if (!nameID || !idpSession) {
			SAMLUtils.log({ msg: 'No NameID or idpSession found for user', userId });
			return;
		}

		const request = _saml.generateLogoutRequest({
			nameID: nameID || idpSession,
			sessionIndex: idpSession,
		});

		SAMLUtils.log({ request, msg: '----Logout Request---' });

		// request.request: actual XML SAML Request
		// request.id: comminucation id which will be mentioned in the ResponseTo field of SAMLResponse

		await Users.setSamlInResponseTo(userId, request.id);

		const result = await _saml.requestToUrl(request.request, 'logout');
		SAMLUtils.log({ msg: 'SAML Logout Request URL generated', result });

		return result;
	},
});
