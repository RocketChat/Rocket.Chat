import type { Readable } from 'node:stream';

import { Users } from '@rocket.chat/models';
import {
	ajv,
	isSamlParseMetadata,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateSamlParseMetadataSuccessResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import { FetchError, serverFetch as fetch } from '@rocket.chat/server-fetch';

import { API } from '../../../server/api/api';
import type { ExtractRoutesFromAPI } from '../../../server/api/ApiClass';
import { settings } from '../../../server/settings';
import { parseIdpMetadata } from '../lib/saml/lib/parsers/IdpMetadata';
import { SAMLServiceProvider } from '../lib/saml/lib/ServiceProvider';
import { SAMLUtils } from '../lib/saml/lib/Utils';

const samlEndpoints = API.v1.post(
	'saml.parseMetadata',
	{
		summary: 'Parse SAML IdP Metadata',
		tags: ['SAML'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Fetches and parses a SAML identity provider (IdP) metadata document from a URL. It returns the IdP certificate, sign-in URL, sign-out URL, and identifier format when those values are available in the metadata.

The **Import IdP metadata** button at the top of **Manage** → **Workspace** → **Settings** → **SAML** uses this endpoint to prefill the corresponding SAML settings. The imported values can be reviewed and edited before they are saved. This endpoint does not save or change any workspace settings.

The metadata request is subject to SSRF protection and the workspace's SSRF allowlist. It has a 20-second timeout and a 1 MB response-size limit.

**Permission required**:
- \`test-admin-options\`

From Rocket.Chat 9.0.0, SAML is available on Starter workspaces and on all premium plans (Commercial, Government, and Defense). It is not available on Community workspaces, where this endpoint returns \`error-action-not-allowed\`. See <a href="https://docs.rocket.chat/docs/our-plans" target="_blank">Our Plans</a> for details.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0            | Added premium plan availability details. The \`403\` response returns \`errorType: error-forbidden\`.       |
|8.8.0            | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						url: 'https://idp.example.com/metadata',
					},
				},
			},
			response: {
				200: {
					Success: {
						value: {
							entryPoint: 'https://idp.example.com/sso/saml',
							idpSLORedirectURL: 'https://idp.example.com/slo/saml',
							cert: `-----BEGIN CERTIFICATE-----
MIIDdzCCAl+gAwIBAgIEXAMPLEONLY
-----END CERTIFICATE-----`,
							identifierFormat: 'urn:oasis:names:tc:SAML:2.0:nameid-format:persistent',
							warnings: [],
							success: true,
						},
					},
				},
				400: {
					'URL blocked': {
						value: {
							success: false,
							error: 'SAML_Metadata_url_blocked',
						},
					},
					'Fetch failed': {
						value: {
							success: false,
							error: 'SAML_Metadata_fetch_failed',
						},
					},
					'Metadata too large': {
						value: {
							success: false,
							error: 'SAML_Metadata_too_large',
						},
					},
					'Invalid metadata': {
						value: {
							success: false,
							error: 'SAML_Metadata_invalid',
						},
					},
					'Not available on Community workspaces': {
						value: {
							success: false,
							error: 'This is an enterprise feature [error-action-not-allowed]',
							errorType: 'error-action-not-allowed',
						},
					},
				},
				403: {
					'Permission Error': {
						value: {
							success: false,
							error: 'User does not have the permissions required for this action',
							errorType: 'error-forbidden',
						},
					},
				},
			},
		},
		authRequired: true,
		permissionsRequired: ['test-admin-options'],
		license: ['saml-enterprise'],
		body: isSamlParseMetadata,
		response: {
			200: validateSamlParseMetadataSuccessResponse,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { url } = this.bodyParams;

		let response;
		try {
			response = await fetch(
				url,
				{
					ignoreSsrfValidation: false,
					allowList: settings.get<string>('SSRF_Allowlist'),
					timeout: 20_000,
					size: 1_000_000,
					headers: { Accept: 'application/samlmetadata+xml, application/xml, text/xml' },
				},
				settings.get<boolean>('Allow_Invalid_SelfSigned_Certs'),
			);
		} catch (err) {
			this.logger.error({ msg: 'Failed to fetch SAML IdP metadata', err });
			if (err instanceof Error && err.message === 'error-ssrf-validation-failed') {
				return API.v1.failure('SAML_Metadata_url_blocked');
			}
			return API.v1.failure('SAML_Metadata_fetch_failed');
		}

		if (!response.ok) {
			(response.body as Readable).destroy();
			return API.v1.failure('SAML_Metadata_fetch_failed');
		}

		let xml: string;
		try {
			xml = await response.text();
		} catch (err) {
			if (err instanceof FetchError && err.type === 'max-size') {
				return API.v1.failure('SAML_Metadata_too_large');
			}
			return API.v1.failure('SAML_Metadata_fetch_failed');
		}

		try {
			const { warnings, ...values } = parseIdpMetadata(xml);
			return API.v1.success({ ...values, warnings });
		} catch (err) {
			this.logger.warn({ msg: 'Failed to parse SAML IdP metadata', err });
			return API.v1.failure('SAML_Metadata_invalid');
		}
	},
);

const samlLogoutEndpoints = API.v1.post(
	'saml.logout',
	{
		summary: 'Start a SAML Single Logout',
		tags: ['SAML'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Builds the logout request that ends the caller's session at the SAML identity provider of \`provider\`, and returns the identity provider \`url\` to send it to. The web client calls it on logout when **Logout Behaviour** is set to end the SAML session. The response has no \`url\` when the caller has no SAML session with that provider; the client then logs out locally.

SAML is available on Starter workspaces and on all premium plans (Commercial, Government, and Defense). It is not available on Community workspaces, where this endpoint returns \`error-action-not-allowed\`. See <a href="https://docs.rocket.chat/docs/our-plans" target="_blank">Our Plans</a> for details.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.2.0   | Added. Replaces the \`samlLogout\` method. |`,
		examples: {
			body: {
				Example: {
					value: {
						provider: 'saml-provider',
					},
				},
			},
			response: {
				200: {
					'SAML session found': {
						value: {
							url: 'https://idp.example.com/slo/saml?SAMLRequest=fZJNb4MwDIb%2FCsqdEsLHaFSoNO0yqZet1Q67RE4wLRIkLA7T9u8X2m7SDu0lvth%2BHr929mieDMNi9H1Vrl0GzcjtJ',
							success: true,
						},
					},
					'No SAML session': {
						value: {
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		license: ['saml-enterprise'],
		body: ajv.compile<{ provider: string }>({
			type: 'object',
			properties: {
				provider: { type: 'string', minLength: 1 },
			},
			required: ['provider'],
			additionalProperties: false,
		}),
		response: {
			200: ajv.compile<{ url?: string }>({
				type: 'object',
				properties: {
					url: { type: 'string' },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { provider } = this.bodyParams;
		const providerConfig = SAMLUtils.serviceProviders.find((serviceProvider) => serviceProvider.provider === provider);
		const user = await Users.getSAMLByIdAndSAMLProvider(this.userId, provider);
		const { nameID, idpSession } = user?.services?.saml ?? {};

		if (!providerConfig || !nameID || !idpSession) {
			SAMLUtils.log({ msg: 'No SAML session to end for the user', userId: this.userId, provider });
			return API.v1.success({});
		}

		const serviceProvider = new SAMLServiceProvider(providerConfig);
		const request = serviceProvider.generateLogoutRequest({ nameID, sessionIndex: idpSession });
		await Users.setSamlInResponseTo(this.userId, request.id);

		const url = await serviceProvider.requestToUrl(request.request, 'logout');
		SAMLUtils.log({ msg: 'SAML Logout Request URL generated', url });

		return API.v1.success({ url });
	},
);

export type SAMLEndpoints = ExtractRoutesFromAPI<typeof samlEndpoints> & ExtractRoutesFromAPI<typeof samlLogoutEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line @typescript-eslint/no-empty-interface, @typescript-eslint/no-empty-object-type
	interface Endpoints extends SAMLEndpoints {}
}
