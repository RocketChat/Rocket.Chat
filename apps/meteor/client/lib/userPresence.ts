/* oxlint-disable react-hooks/rules-of-hooks */
import type { IUser } from '@rocket.chat/core-typings';
import { UserStatus } from '@rocket.chat/core-typings';
import { useConnectionStatus, useIsLoggingIn, useMethod, useUser, useUserPreference } from '@rocket.chat/ui-contexts';
import { useEffect, useState } from 'react';

import { withDebouncing } from '../../lib/utils/highOrderFunctions';
import { Users } from '../stores';
import { callDesktopBridge } from './utils/callDesktopBridge';

// TODO: merge this with the current React-based implementation of idle detection

export class UserPresence {
	private user: IUser | undefined;

	private timer: ReturnType<typeof setTimeout> | undefined;

	private status: UserStatus = UserStatus.ONLINE;

	private awayTime: number | undefined = 60_000;

	private connected = true;

	private lastActivityAt = Date.now();

	private idle = false;

	private desktopDetectsIdle = false;

	private goOnline: () => Promise<boolean | undefined> = async () => undefined;

	private goAway: () => Promise<boolean | undefined> = async () => undefined;

	private storeUser: (doc: IUser) => void = () => undefined;

	startTimer() {
		this.stopTimer();
		if (!this.awayTime) return;
		const remaining = Math.max(this.awayTime - (Date.now() - this.lastActivityAt), 0);
		this.timer = setTimeout(this.setAway, remaining);
	}

	private stopTimer() {
		clearTimeout(this.timer);
	}

	private readonly registerActivity = () => {
		this.lastActivityAt = Date.now();
		this.idle = false;
		this.setStatus(UserStatus.ONLINE);
	};

	private readonly setAway = () => {
		this.idle = true;
		this.setStatus(UserStatus.AWAY);
	};

	private isIdle(): boolean {
		if (this.awayTime) {
			return Date.now() - this.lastActivityAt >= this.awayTime;
		}
		return this.idle;
	}

	private readonly applyStatus = async (newStatus: UserStatus.ONLINE | UserStatus.AWAY, { force = false } = {}) => {
		if (!this.connected) {
			return;
		}

		if (newStatus === this.status && !force) {
			this.startTimer();
			return;
		}

		if (this.user?.status !== newStatus && this.user?.statusDefault === newStatus) {
			this.storeUser({ ...this.user, status: newStatus });
		}

		switch (newStatus) {
			case UserStatus.ONLINE:
				this.startTimer();
				await this.goOnline();
				break;

			case UserStatus.AWAY:
				this.stopTimer();
				await this.goAway();
				break;
		}

		this.status = newStatus;
	};

	private readonly setStatus = withDebouncing({ wait: 1000 })(this.applyStatus);

	/**
	 * When auto-away is enabled, after a dropped socket, reconnection, or network change,
	 * the server sets the user as online. Since we may have marked the user away in the UI,
	 * we need to re-send away to the server if still idle.
	 */
	private readonly reassertPresence = () => {
		this.setStatus.cancel();

		// The desktop app knows the real idle state, which may have changed while the client could not hear it.
		if (this.desktopDetectsIdle && this.askDesktopToReassert()) {
			return;
		}

		if (!this.isIdle()) {
			void this.applyStatus(UserStatus.ONLINE);
			return;
		}

		void this.applyStatus(UserStatus.AWAY, { force: true });
	};

	private askDesktopToReassert(): boolean {
		return (
			callDesktopBridge((desktop) => {
				if (!desktop.reassertUserPresenceDetection) return false;
				desktop.reassertUserPresenceDetection();
				return true;
			}) === true
		);
	}

	readonly use = () => {
		const user = useUser() ?? undefined;
		const { connected } = useConnectionStatus();
		const isLoggingIn = useIsLoggingIn();
		const enableAutoAway = useUserPreference<boolean>('enableAutoAway');
		const idleTimeLimit = useUserPreference<number>('idleTimeLimit') ?? 300;
		const { RocketChatDesktop } = window;
		// The desktop app detects idleness itself; when it cannot, the browser's own detection takes over.
		const [desktopDetectsIdle, setDesktopDetectsIdle] = useState(() => Boolean(RocketChatDesktop));

		const awayTime = enableAutoAway && !desktopDetectsIdle ? idleTimeLimit * 1000 : undefined;

		this.user = user;
		this.connected = connected;
		this.desktopDetectsIdle = desktopDetectsIdle;
		this.goOnline = useMethod('UserPresence:online');
		this.goAway = useMethod('UserPresence:away');
		this.storeUser = Users.useStore((state) => state.store);

		useEffect(() => {
			if (!RocketChatDesktop) return;

			const registered =
				callDesktopBridge((desktop) => {
					desktop.setUserPresenceDetection({
						isAutoAwayEnabled: enableAutoAway ?? false,
						idleThreshold: idleTimeLimit,
						setUserOnline: (online) => {
							this.idle = !online;
							this.setStatus.cancel();
							this.setStatus(online ? UserStatus.ONLINE : UserStatus.AWAY, { force: true });
						},
					});
					return true;
				}) === true;
			setDesktopDetectsIdle(registered);
			if (!registered) {
				// The browser saw no activity while the desktop app detected it, so its countdown starts now for an active user.
				if (!this.idle) this.lastActivityAt = Date.now();
				return;
			}

			return () => {
				callDesktopBridge((desktop) =>
					desktop.setUserPresenceDetection({
						isAutoAwayEnabled: false,
						idleThreshold: null,
						setUserOnline: () => undefined,
					}),
				);
			};
		}, [RocketChatDesktop, enableAutoAway, idleTimeLimit]);

		useEffect(() => {
			if (desktopDetectsIdle) return;

			const documentEvents = ['mousemove', 'mousedown', 'touchend', 'keydown'] as const;
			documentEvents.forEach((key) => document.addEventListener(key, this.registerActivity));
			window.addEventListener('focus', this.registerActivity);

			return () => {
				documentEvents.forEach((key) => document.removeEventListener(key, this.registerActivity));
				window.removeEventListener('focus', this.registerActivity);
			};
		}, [desktopDetectsIdle]);

		useEffect(() => {
			this.awayTime = awayTime;

			if (!connected) {
				this.setStatus.cancel();
				this.stopTimer();
				this.status = UserStatus.OFFLINE;
				return;
			}

			if (!user?._id || isLoggingIn) return;

			this.reassertPresence();
		}, [connected, isLoggingIn, user?._id, awayTime]);
	};
}
