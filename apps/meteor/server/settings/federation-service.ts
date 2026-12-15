import { generateEd25519RandomSecretKey } from '@rocket.chat/federation-matrix';
import { Random } from '@rocket.chat/random';
import { XMPP_SERVER_DEFAULTS } from '@rocket.chat/xmpp-server';

import { settingsRegistry } from '.';

export const createFederationServiceSettings = async (): Promise<void> => {
	await settingsRegistry.addGroup('Federation', async function () {
		await this.add('Federation_Service_Enabled', false, {
			type: 'boolean',
			public: true,
			enterprise: true,
			modules: ['federation'],
			invalidValue: false,
		});

		await this.add('Federation_Service_Domain', '', {
			type: 'string',
			public: false,
			enterprise: true,
			modules: ['federation'],
			invalidValue: '',
			alert: 'Federation_Service_Domain_Alert',
		});

		await this.add('Federation_Service_Matrix_Signing_Algorithm', 'ed25519', {
			type: 'select',
			public: false,
			values: [{ key: 'ed25519', i18nLabel: 'ed25519' }],
			enterprise: true,
			modules: ['federation'],
			invalidValue: 'ed25519',
		});

		await this.add('Federation_Service_Matrix_Signing_Version', '0', {
			type: 'string',
			public: false,
			readonly: true,
			enterprise: true,
			modules: ['federation'],
			invalidValue: '0',
		});

		const randomKey = generateEd25519RandomSecretKey().toString('base64');

		// https://spec.matrix.org/v1.16/appendices/#signing-details
		await this.add('Federation_Service_Matrix_Signing_Key', randomKey, {
			type: 'password',
			public: false,
			enterprise: true,
			modules: ['federation'],
			invalidValue: '',
		});

		await this.add('Federation_Service_max_allowed_size_of_public_rooms_to_join', 100, {
			type: 'int',
			public: false,
			alert: 'Federation_Service_max_allowed_size_of_public_rooms_to_join_Alert',
			enterprise: true,
			modules: ['federation'],
			invalidValue: false,
		});

		await this.add('Federation_Service_Allow_List', '', {
			type: 'string',
			i18nLabel: 'Federation_Service_Allow_List',
			i18nDescription: 'Federation_Service_Allow_List_Description',
			public: false,
		});

		await this.add('Federation_Service_EDU_Process_Typing', true, {
			type: 'boolean',
			public: false,
			enterprise: true,
			modules: ['federation'],
			invalidValue: false,
			alert: 'Federation_Service_EDU_Process_Typing_Alert',
		});

		await this.add('Federation_Service_EDU_Process_Presence', false, {
			type: 'boolean',
			public: false,
			enterprise: true,
			modules: ['federation'],
			invalidValue: false,
			alert: 'Federation_Service_EDU_Process_Presence_Alert',
		});

		await this.add('Federation_Service_EDU_Process_Receipt', false, {
			type: 'boolean',
			public: true,
			enterprise: true,
			modules: ['federation'],
			invalidValue: false,
			alert: 'Federation_Service_EDU_Process_Receipt_Alert',
		});

		await this.add('Federation_Service_Join_Encrypted_Rooms', false, {
			type: 'boolean',
			public: false,
			enterprise: true,
			modules: ['federation'],
			invalidValue: false,
		});

		await this.add('Federation_Service_Join_Non_Private_Rooms', false, {
			type: 'boolean',
			public: false,
			enterprise: true,
			modules: ['federation'],
			invalidValue: false,
		});

		await this.add('Federation_Service_Validate_User_Domain', false, {
			type: 'boolean',
			public: false,
			enterprise: true,
			modules: ['federation'],
			invalidValue: false,
		});

		await this.section('XMPP', async function () {
			await this.add('Federation_XMPP_Enabled', false, {
				type: 'boolean',
				enterprise: true,
				modules: ['federation'],
				i18nLabel: 'Enabled',
				invalidValue: false,
				enableQuery: { _id: 'Federation_Service_Enabled', value: true },
			});

			await this.add('Federation_XMPP_Bridge_URL', '', {
				type: 'string',
				enterprise: true,
				modules: ['federation'],
				invalidValue: '',
				enableQuery: { _id: 'Federation_XMPP_Enabled', value: true },
			});

			await this.add('Federation_XMPP_Bridge_HS_Token', '', {
				type: 'password',
				enterprise: true,
				modules: ['federation'],
				invalidValue: '',
				enableQuery: { _id: 'Federation_XMPP_Enabled', value: true },
			});

			await this.add('Federation_XMPP_Bridge_AS_Token', '', {
				type: 'password',
				enterprise: true,
				modules: ['federation'],
				invalidValue: '',
				enableQuery: { _id: 'Federation_XMPP_Enabled', value: true },
			});
		});

		// Native XMPP server (independent from the XMPP-via-Matrix bridge above)
		await this.section('XMPP_Server', async function () {
			await this.add('XMPP_Server_Enabled', false, {
				type: 'boolean',
				public: true,
				enterprise: true,
				modules: ['federation'],
				i18nLabel: 'Enabled',
				invalidValue: false,
				alert: 'XMPP_Server_Enabled_Alert',
			});

			const enableQuery = { _id: 'XMPP_Server_Enabled', value: true };

			await this.add('XMPP_Server_Domain', '', {
				type: 'string',
				enterprise: true,
				modules: ['federation'],
				invalidValue: '',
				alert: 'XMPP_Server_Domain_Alert',
				enableQuery,
			});

			await this.add('XMPP_Server_Port', XMPP_SERVER_DEFAULTS.port, {
				type: 'int',
				enterprise: true,
				modules: ['federation'],
				invalidValue: XMPP_SERVER_DEFAULTS.port,
				enableQuery,
			});

			await this.add('XMPP_Server_Location', '', {
				type: 'string',
				enterprise: true,
				modules: ['federation'],
				invalidValue: '',
				enableQuery,
			});

			await this.add('XMPP_Server_Registration_URL', '', {
				type: 'string',
				enterprise: true,
				modules: ['federation'],
				invalidValue: '',
				enableQuery,
			});

			await this.add('XMPP_Server_Information_URL', '', {
				type: 'string',
				enterprise: true,
				modules: ['federation'],
				invalidValue: '',
				enableQuery,
			});

			await this.add('XMPP_Server_TLS_Certificate', '', {
				type: 'string',
				multiline: true,
				enterprise: true,
				modules: ['federation'],
				invalidValue: '',
				secret: true,
				enableQuery,
			});

			await this.add('XMPP_Server_TLS_Key', '', {
				type: 'string',
				enterprise: true,
				multiline: true,
				modules: ['federation'],
				invalidValue: '',
				secret: true,
				enableQuery,
			});

			await this.add('XMPP_Server_TLS_CA', '', {
				type: 'string',
				multiline: true,
				enterprise: true,
				modules: ['federation'],
				invalidValue: '',
				enableQuery,
			});

			await this.add('XMPP_Server_TLS_CRL', '', {
				type: 'string',
				multiline: true,
				enterprise: true,
				modules: ['federation'],
				invalidValue: '',
				enableQuery,
			});

			await this.add('XMPP_Server_TLS_OCSP', true, {
				type: 'boolean',
				enterprise: true,
				modules: ['federation'],
				invalidValue: true,
				enableQuery: [enableQuery, { _id: 'XMPP_Server_FMN_Profile', value: true }],
			});

			await this.add('XMPP_Server_FMN_Profile', false, {
				type: 'boolean',
				public: true,
				enterprise: true,
				modules: ['federation'],
				invalidValue: false,
				enableQuery,
			});

			await this.add('XMPP_Server_MUC_Subdomain', XMPP_SERVER_DEFAULTS.mucSubdomain, {
				type: 'string',
				enterprise: true,
				modules: ['federation'],
				invalidValue: XMPP_SERVER_DEFAULTS.mucSubdomain,
				enableQuery,
			});

			await this.add('XMPP_Server_Domain_Allow_List', '', {
				type: 'string',
				enterprise: true,
				modules: ['federation'],
				invalidValue: '',
				enableQuery,
			});

			await this.add('XMPP_Server_Presence_Enabled', true, {
				type: 'boolean',
				enterprise: true,
				modules: ['federation'],
				invalidValue: false,
				enableQuery,
			});

			await this.add('XMPP_Server_User_Search', false, {
				type: 'boolean',
				enterprise: true,
				modules: ['federation'],
				invalidValue: false,
				enableQuery,
			});

			await this.add('XMPP_Server_Forms', false, {
				type: 'boolean',
				// Rooms offer their forms only while this is on
				public: true,
				enterprise: true,
				modules: ['federation'],
				invalidValue: false,
				enableQuery,
			});

			// Not enterprise: an invalidValue would replace the secret when the license lapses and orphan every derived id
			await this.add('XMPP_Server_Message_Id_Secret', Random.secret(), {
				type: 'string',
				secret: true,
				hidden: true,
			});
		});
	});
};
