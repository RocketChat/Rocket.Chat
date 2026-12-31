import { settingsRegistry } from '../../../server/settings';

export function addSettings(): Promise<void> {
	return settingsRegistry.addGroup('Video_Conference', async function () {
		await this.with(
			{
				enterprise: true,
				modules: ['videoconference-enterprise'],
			},
			async function () {
				await this.add('VideoConf_Enable_DMs', true, {
					type: 'boolean',
					public: true,
					invalidValue: true,
				});

				await this.add('VideoConf_Enable_Channels', true, {
					type: 'boolean',
					public: true,
					invalidValue: true,
				});

				await this.add('VideoConf_Enable_Groups', true, {
					type: 'boolean',
					public: true,
					invalidValue: true,
				});

				await this.add('VideoConf_Enable_Teams', true, {
					type: 'boolean',
					public: true,
					invalidValue: true,
				});

				const discussionsEnabled = { _id: 'Discussion_enabled', value: true };

				await this.add('VideoConf_Enable_Persistent_Chat', false, {
					type: 'boolean',
					public: true,
					invalidValue: false,
					alert: 'VideoConf_Enable_Persistent_Chat_Alert',
					enableQuery: [discussionsEnabled],
				});

				const persistentChatEnabled = { _id: 'VideoConf_Enable_Persistent_Chat', value: true };

				await this.add('VideoConf_Persistent_Chat_Discussion_Name', 'Video Call Chat', {
					type: 'string',
					public: true,
					invalidValue: 'Conference Call Chat History',
					i18nDescription: 'VideoConf_Persistent_Chat_Discussion_Name_Description',
					enableQuery: [discussionsEnabled, persistentChatEnabled],
				});

				await this.section('VideoConf_LiveKit', async function () {
					// Sold apart from the rest of video conferencing, so licensed by a module of its own.
					await this.with({ modules: ['video-conference-native'] }, async function () {
						await this.add('VideoConf_LiveKit_Enabled', false, {
							type: 'boolean',
							public: true,
							invalidValue: false,
							alert: 'VideoConf_LiveKit_Beta_Alert',
							i18nDescription: 'VideoConf_LiveKit_Enabled_Description',
						});

						const livekitEnabled = { _id: 'VideoConf_LiveKit_Enabled', value: true };

						await this.add('VideoConf_LiveKit_Url', '', {
							type: 'string',
							invalidValue: '',
							enableQuery: [livekitEnabled],
						});

						// Where this server reaches LiveKit's server API, for a LiveKit that browsers and this server reach at
						// different addresses. Empty means the same address as the browsers'.
						await this.add('VideoConf_LiveKit_Api_Url', '', {
							type: 'string',
							invalidValue: '',
							i18nDescription: 'VideoConf_LiveKit_Api_Url_Description',
							enableQuery: [livekitEnabled],
						});

						await this.add('VideoConf_LiveKit_Api_Key', '', {
							type: 'string',
							secret: true,
							invalidValue: '',
							enableQuery: [livekitEnabled],
						});

						await this.add('VideoConf_LiveKit_Api_Secret', '', {
							type: 'password',
							secret: true,
							invalidValue: '',
							enableQuery: [livekitEnabled],
						});

						await this.add('VideoConf_LiveKit_Token_TTL', 6, {
							type: 'int',
							invalidValue: 6,
							i18nDescription: 'VideoConf_LiveKit_Token_TTL_Description',
							enableQuery: [livekitEnabled],
						});
					});
				});

				// The switch for the whole call-window experience; off means the client behaves as it did before
				// any of it existed. Deliberately not gated on `VideoConf_Enable_Persistent_Chat`, so a workspace
				// already running persistent chat sees no change until this is turned on. See [the feature
				// doc](../../../../../docs/features/video-conference-persistent-chat/README.md#the-setting).
				await this.add('VideoConf_Conference_Window_Enabled', false, {
					type: 'boolean',
					public: true,
					invalidValue: false,
					i18nDescription: 'VideoConf_Conference_Window_Enabled_Description',
				});

				const conferenceWindowEnabled = { _id: 'VideoConf_Conference_Window_Enabled', value: true };

				// Where a call's chat lives, and only meaningful with the window: a thread off the call message is
				// what its chat panel is built around. Without the window the chat is the discussion persistent
				// chat has always created, which is why this only applies while the window is on — turning the
				// window off puts a workspace back exactly where it was, whatever it left this set to.
				await this.add('VideoConf_Persistent_Chat_Mode', 'thread', {
					type: 'select',
					values: [
						{ key: 'main_room', i18nLabel: 'VideoConf_Persistent_Chat_Mode_Main_Room' },
						{ key: 'thread', i18nLabel: 'VideoConf_Persistent_Chat_Mode_Thread' },
					],
					public: true,
					invalidValue: 'thread',
					i18nDescription: 'VideoConf_Persistent_Chat_Mode_Description',
					enableQuery: [persistentChatEnabled, conferenceWindowEnabled],
				});
			},
		);
	});
}
