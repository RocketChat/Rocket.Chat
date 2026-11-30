import type { ConferenceCallType } from '@rocket.chat/core-typings';

export type SchedulingProfile = {
	id: string;
	callType: ConferenceCallType;
	sipAlias: boolean;
	/** The add-in shows the name this setting holds, or the default when it is empty. */
	nameSettingId: string;
	defaultName: string;
};

/** The kinds of conference a booking may ask for, in the order the add-in offers them; fixed until workspaces manage their own. */
export const SCHEDULING_PROFILES: readonly SchedulingProfile[] = [
	{
		id: 'audio',
		callType: 'audio',
		sipAlias: false,
		nameSettingId: 'Pexip_Integration_Outlook_AddIn_String_Profile_Audio',
		defaultName: 'Audio Conference',
	},
	{
		id: 'video',
		callType: 'video',
		sipAlias: false,
		nameSettingId: 'Pexip_Integration_Outlook_AddIn_String_Profile_Video',
		defaultName: 'Video Conference',
	},
	{
		id: 'audio-sip',
		callType: 'audio',
		sipAlias: true,
		nameSettingId: 'Pexip_Integration_Outlook_AddIn_String_Profile_Audio_SIP',
		defaultName: 'Audio Conference with SIP dial-in',
	},
	{
		id: 'video-sip',
		callType: 'video',
		sipAlias: true,
		nameSettingId: 'Pexip_Integration_Outlook_AddIn_String_Profile_Video_SIP',
		defaultName: 'Video Conference with SIP dial-in',
	},
];
