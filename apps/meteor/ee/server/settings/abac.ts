import bannersConfigSchema from '@rocket.chat/abac/docs/classification-banners.schema.json';

import { settingsRegistry } from '../../../server/settings';
import { validCron } from '../../../server/settings/functions/validationRuleBuilders';

const abacEnabledQuery = { _id: 'ABAC_Enabled', value: true };
const enforceAllRoomsQuery = [abacEnabledQuery, { _id: 'ABAC_Enforce_All_Rooms', value: true }];
const virtruPdpQuery = [abacEnabledQuery, { _id: 'ABAC_PDP_Type', value: 'virtru' }];
const localPdpQuery = [abacEnabledQuery, { _id: 'ABAC_PDP_Type', value: 'local' }];
const securityLabelsQuery = [...localPdpQuery, { _id: 'ABAC_Security_Labels_Enabled', value: true }];

export function addSettings(): Promise<void> {
	return settingsRegistry.addGroup('General', async function () {
		await this.with(
			{
				enterprise: true,
				modules: ['abac'],
			},
			async function () {
				await this.add('ABAC_Enabled', false, {
					type: 'boolean',
					public: true,
					invalidValue: false,
					section: 'ABAC',
					i18nDescription: 'ABAC_Enabled_Description',
				});
				await this.add('ABAC_Required_Attributes', [], {
					type: 'multiLookup',
					lookupEndpoint: 'v1/abac/attributes.listKeys',
					public: false,
					invalidValue: [],
					section: 'ABAC',
					i18nDescription: 'ABAC_Required_Attributes_Description',
					enableQuery: enforceAllRoomsQuery,
				});
				await this.add('ABAC_Enforce_All_Rooms', false, {
					type: 'boolean',
					public: true,
					invalidValue: false,
					section: 'ABAC',
					i18nDescription: 'ABAC_Enforce_All_Rooms_Description',
					enableQuery: abacEnabledQuery,
				});
				await this.add('ABAC_Discussion_Enabled_Restore', '', {
					type: 'string',
					public: false,
					hidden: true,
					invalidValue: '',
					section: 'ABAC',
				});
				await this.add('ABAC_PDP_Type', 'local', {
					type: 'select',
					public: true,
					section: 'ABAC',
					invalidValue: 'local',
					values: [
						{ key: 'local', i18nLabel: 'ABAC_PDP_Type_Local' },
						{ key: 'virtru', i18nLabel: 'ABAC_PDP_Type_Virtru' },
					],
					alert: 'ABAC_PDP_Type_Switch_Alert',
					enableQuery: abacEnabledQuery,
				});
				await this.add('ABAC_Restrict_To_Owned_Attributes', true, {
					type: 'boolean',
					public: true,
					invalidValue: false,
					section: 'ABAC',
					i18nDescription: 'ABAC_Restrict_To_Owned_Attributes_Description',
					enableQuery: localPdpQuery,
				});
				await this.add('ABAC_Attribute_Store', 'local', {
					type: 'select',
					public: true,
					section: 'ABAC_Virtru_PDP_Configuration',
					invalidValue: 'local',
					values: [
						{ key: 'local', i18nLabel: 'ABAC_Attribute_Store_Local' },
						{ key: 'virtru', i18nLabel: 'ABAC_Attribute_Store_Virtru' },
					],
					i18nDescription: 'ABAC_Attribute_Store_Description',
					alert: 'ABAC_Attribute_Store_Switch_Alert',
					enableQuery: virtruPdpQuery,
				});
				await this.add('ABAC_ShowAttributesInRooms', false, {
					type: 'boolean',
					public: true,
					invalidValue: false,
					section: 'ABAC',
					enableQuery: abacEnabledQuery,
				});
				await this.add('ABAC_Classification_Banners_Enabled', false, {
					type: 'boolean',
					public: true,
					invalidValue: false,
					section: 'ABAC_Classification_Banners',
					enableQuery: abacEnabledQuery,
					i18nDescription: 'ABAC_Classification_Banners_Enabled_Description',
				});
				await this.add('ABAC_Classification_Banners_Config', '', {
					type: 'code',
					code: 'application/json',
					multiline: true,
					public: false,
					invalidValue: '',
					section: 'ABAC_Classification_Banners',
					enableQuery: [abacEnabledQuery, { _id: 'ABAC_Classification_Banners_Enabled', value: true }],
					i18nDescription: 'ABAC_Classification_Banners_Config_Description',
					schema: bannersConfigSchema,
				});
				await this.add('ABAC_Security_Labels_In_Use', false, {
					type: 'boolean',
					public: false,
					hidden: true,
					section: 'ABAC_Security_Labels',
				});
				await this.add('ABAC_Security_Policy_Id', '', {
					type: 'string',
					public: true,
					hidden: true,
					invalidValue: '',
					section: 'ABAC_Security_Labels',
				});
				await this.add('ABAC_Security_Labels_Enabled', false, {
					type: 'boolean',
					public: true,
					invalidValue: false,
					section: 'ABAC_Security_Labels',
					i18nDescription: 'ABAC_Security_Labels_Enabled_Description',
					enableQuery: localPdpQuery,
					validation: [
						{ query: { value: false }, appliesWhen: { _id: 'ABAC_Enabled', value: false } },
						{ query: { value: false }, appliesWhen: { _id: 'ABAC_PDP_Type', value: 'virtru' } },
						{ query: { value: false }, appliesWhen: { _id: 'ABAC_Security_Policy_Id', value: '' } },
					],
				});
				await this.add('ABAC_Security_Labels_Max_SPIF_Size', 1024, {
					type: 'int',
					public: false,
					invalidValue: 1024,
					section: 'ABAC_Security_Labels',
					i18nDescription: 'ABAC_Security_Labels_Max_SPIF_Size_Description',
					enableQuery: localPdpQuery,
				});
				await this.add('ABAC_Security_Labels_Required', true, {
					type: 'boolean',
					public: true,
					invalidValue: true,
					section: 'ABAC_Security_Labels',
					i18nDescription: 'ABAC_Security_Labels_Required_Description',
					enableQuery: securityLabelsQuery,
				});
				await this.add('ABAC_Security_Labels_Default_Room_Label', 'none', {
					type: 'select',
					public: true,
					invalidValue: 'none',
					section: 'ABAC_Security_Labels',
					values: [
						{ key: 'none', i18nLabel: 'ABAC_Security_Labels_Default_Room_Label_None' },
						{ key: 'lowest', i18nLabel: 'ABAC_Security_Labels_Default_Room_Label_Lowest' },
						{ key: 'highest', i18nLabel: 'ABAC_Security_Labels_Default_Room_Label_Highest' },
					],
					i18nDescription: 'ABAC_Security_Labels_Default_Room_Label_Description',
					enableQuery: securityLabelsQuery,
				});
				await this.add('ABAC_Security_Labels_Display', 'short', {
					type: 'select',
					public: true,
					invalidValue: 'short',
					section: 'ABAC_Security_Labels',
					values: [
						{ key: 'short', i18nLabel: 'ABAC_Security_Labels_Display_Short' },
						{ key: 'full', i18nLabel: 'ABAC_Security_Labels_Display_Full' },
					],
					enableQuery: securityLabelsQuery,
				});
				await this.add('ABAC_Security_Labels_After_Send', 'keep', {
					type: 'select',
					public: true,
					invalidValue: 'keep',
					section: 'ABAC_Security_Labels',
					values: [
						{ key: 'keep', i18nLabel: 'ABAC_Security_Labels_After_Send_Keep' },
						{ key: 'room-default', i18nLabel: 'ABAC_Security_Labels_After_Send_Room_Default' },
					],
					enableQuery: securityLabelsQuery,
				});
				await this.add('ABAC_Security_Labels_Allow_Text_Edits', true, {
					type: 'boolean',
					public: true,
					invalidValue: true,
					section: 'ABAC_Security_Labels',
					i18nDescription: 'ABAC_Security_Labels_Allow_Text_Edits_Description',
					enableQuery: securityLabelsQuery,
				});
				await this.add('Abac_Cache_Decision_Time_Seconds', 300, {
					type: 'int',
					public: true,
					section: 'ABAC',
					invalidValue: 0,
					enableQuery: abacEnabledQuery,
				});

				// Virtru PDP Configuration
				await this.add('ABAC_Virtru_Base_URL', '', {
					type: 'string',
					public: false,
					invalidValue: '',
					section: 'ABAC_Virtru_PDP_Configuration',
					enableQuery: virtruPdpQuery,
				});
				await this.add('ABAC_Virtru_Client_ID', '', {
					type: 'string',
					public: false,
					invalidValue: '',
					section: 'ABAC_Virtru_PDP_Configuration',
					enableQuery: virtruPdpQuery,
				});
				await this.add('ABAC_Virtru_Client_Secret', '', {
					type: 'password',
					public: false,
					invalidValue: '',
					section: 'ABAC_Virtru_PDP_Configuration',
					enableQuery: virtruPdpQuery,
				});
				await this.add('ABAC_Virtru_OIDC_Endpoint', '', {
					type: 'string',
					public: false,
					invalidValue: '',
					section: 'ABAC_Virtru_PDP_Configuration',
					i18nDescription: 'ABAC_Virtru_OIDC_Endpoint_Description',
					enableQuery: virtruPdpQuery,
				});
				await this.add('ABAC_Virtru_Default_Entity_Key', 'emailAddress', {
					type: 'select',
					public: false,
					invalidValue: 'emailAddress',
					section: 'ABAC_Virtru_PDP_Configuration',
					i18nDescription: 'ABAC_Virtru_Default_Entity_Key_Description',
					values: [
						{ key: 'emailAddress', i18nLabel: 'ABAC_Virtru_Entity_Key_Email' },
						{ key: 'oidcIdentifier', i18nLabel: 'ABAC_Virtru_Entity_Key_OIDC' },
					],
					enableQuery: virtruPdpQuery,
				});
				await this.add('ABAC_Virtru_Attribute_Namespace', 'example.com', {
					type: 'string',
					public: false,
					invalidValue: 'example.com',
					section: 'ABAC_Virtru_PDP_Configuration',
					i18nDescription: 'ABAC_Virtru_Attribute_Namespace_Description',
					enableQuery: virtruPdpQuery,
				});
				await this.add('ABAC_Virtru_Sync_Interval', '*/5 * * * *', {
					type: 'string',
					validation: [validCron()],
					public: false,
					invalidValue: '*/5 * * * *',
					section: 'ABAC_Virtru_PDP_Configuration',
					i18nDescription: 'ABAC_Virtru_Sync_Interval_Description',
					enableQuery: virtruPdpQuery,
				});
				await this.add(
					'ABAC_Virtru_Test_Connection',
					{ method: 'GET', path: '/v1/abac/pdp/health' },
					{
						type: 'action',
						actionText: 'ABAC_Virtru_Test_Connection_Action',
						invalidValue: '',
						section: 'ABAC_Virtru_PDP_Configuration',
						enableQuery: virtruPdpQuery,
					},
				);
			},
		);
	});
}
