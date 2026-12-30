import type { ComponentChildren } from 'preact';
import { createContext } from 'preact';
import { useContext, useEffect, useMemo, useState } from 'preact/hooks';
import queryString from 'query-string';

import { isActiveSession } from '../../helpers/isActiveSession';
import { loadConfig } from '../../lib/main';
import { parentCall } from '../../lib/parentCall';
import { loadMessages } from '../../lib/room';
import Triggers from '../../lib/triggers';
import type { StoreState } from '../../store';
import { StoreContext } from '../../store';

const { parse } = queryString;

export type ScreenTheme = {
	color: string;
	fontColor: string;
	iconColor: string;
	position?: 'left' | 'right';
	guestBubbleBackgroundColor?: string;
	agentBubbleBackgroundColor?: string;
	background?: string;
	hideAgentAvatar: boolean;
	hideGuestAvatar: boolean;
	hideExpandChat: boolean;
};

export type ScreenContextValue = {
	hideWatermark: boolean;
	livechatLogo: { url: string } | undefined;
	notificationsEnabled: boolean;
	minimized: boolean;
	expanded: boolean;
	windowed: boolean;
	sound:
		| {
				src: string;
				play: boolean;
		  }
		| undefined;
	alerts: StoreState['alerts'];
	modal: ComponentChildren;
	onEnableNotifications: () => unknown;
	onDisableNotifications: () => unknown;
	onMinimize: () => unknown;
	onRestore: () => void;
	onOpenWindow: () => unknown;
	onDismissAlert: (id?: string) => void;
	dismissNotification: () => void;
	theme: ScreenTheme;
};

export const ScreenContext = createContext<ScreenContextValue>({
	hideWatermark: false,
	livechatLogo: undefined,
	notificationsEnabled: true,
	minimized: true,
	expanded: false,
	windowed: false,
	sound: undefined,
	alerts: [],
	modal: null,
	onEnableNotifications: () => undefined,
	onDisableNotifications: () => undefined,
	onMinimize: () => undefined,
	onRestore: () => undefined,
	onOpenWindow: () => undefined,
	onDismissAlert: () => undefined,
	dismissNotification: () => undefined,
	theme: {
		color: '',
		fontColor: '',
		iconColor: '',
		hideAgentAvatar: false,
		hideGuestAvatar: true,
		hideExpandChat: false,
	},
});

export type ScreenProviderProps = {
	children: ComponentChildren;
};

export const ScreenProvider = ({ children }: ScreenProviderProps) => {
	const store = useContext(StoreContext);
	const {
		token,
		dispatch,
		config,
		sound,
		minimized = true,
		undocked = false,
		expanded = false,
		alerts,
		modal,
		iframe,
		customFieldsQueue,
	} = store;
	const { color, position: configPosition, background, hideExpandChat } = config.theme || {};
	const { livechatLogo, hideWatermark = false } = config.settings || {};

	const {
		color: customColor,
		fontColor: customFontColor,
		iconColor: customIconColor,
		guestBubbleBackgroundColor,
		agentBubbleBackgroundColor,
		position: customPosition,
		background: customBackground,
		hideAgentAvatar = false,
		hideGuestAvatar = true,
		hideExpandChat: customHideExpandChat = false,
	} = iframe.theme || {};

	const [poppedOut, setPopedOut] = useState(false);

	const position = customPosition || configPosition || 'right';

	useEffect(() => {
		parentCall('setWidgetPosition', position || 'right');
	}, [position]);

	const handleEnableNotifications = () => {
		dispatch({ sound: { ...sound, enabled: true } });
	};

	const handleDisableNotifications = () => {
		dispatch({ sound: { ...sound, enabled: false } });
	};

	const handleMinimize = () => {
		parentCall('minimizeWindow');
		dispatch({ minimized: true });
	};

	const handleRestore = () => {
		parentCall('restoreWindow');

		void (async () => {
			if (undocked) {
				// Cross-tab communication will not work here due cross origin (usually the widget parent and the RC server will have different urls)
				// So we manually update the widget to get the messages and actions done while undocked
				await loadConfig();
				await loadMessages();
			}

			dispatch({ minimized: false, undocked: false });

			Triggers.callbacks?.emit('chat-opened-by-visitor');
		})();
	};

	const handleOpenWindow = () => {
		parentCall('openPopout', { token, iframe, customFieldsQueue });
		dispatch({ undocked: true, minimized: false });
	};

	const handleDismissAlert = (id?: string) => {
		dispatch({ alerts: alerts.filter((alert) => alert.id !== id) });
	};

	const dismissNotification = () => !isActiveSession();

	useEffect(() => {
		// Checking if the window is poppedOut and setting parent minimized if yes for the restore purpose
		const poppedOut = parse(window.location.search).mode === 'popout';
		setPopedOut(poppedOut);
		if (poppedOut) {
			dispatch({ minimized: false, undocked: true });
		}
	}, [dispatch]);

	const screenProps: ScreenContextValue = {
		hideWatermark,
		livechatLogo,
		notificationsEnabled: sound?.enabled ?? true,
		minimized: !poppedOut && (minimized || undocked),
		expanded: !minimized && expanded,
		windowed: poppedOut,
		sound: useMemo(() => (sound?.src && sound?.play ? { src: sound.src, play: sound.play } : undefined), [sound]),
		alerts,
		modal,
		onEnableNotifications: handleEnableNotifications,
		onDisableNotifications: handleDisableNotifications,
		onMinimize: handleMinimize,
		onRestore: handleRestore,
		onOpenWindow: handleOpenWindow,
		onDismissAlert: handleDismissAlert,
		dismissNotification,
		theme: {
			color: customColor || color || '',
			fontColor: customFontColor || '',
			iconColor: customIconColor || '',
			position,
			guestBubbleBackgroundColor,
			agentBubbleBackgroundColor,
			background: customBackground || background,
			hideAgentAvatar,
			hideGuestAvatar,
			hideExpandChat: customHideExpandChat || hideExpandChat || false,
		},
	};

	return <ScreenContext.Provider value={screenProps}>{children}</ScreenContext.Provider>;
};
