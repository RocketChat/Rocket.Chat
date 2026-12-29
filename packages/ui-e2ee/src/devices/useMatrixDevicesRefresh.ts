import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { useEffect, useRef } from 'react';

import { useMatrixClient } from '../client/MatrixClientContext.js';

type Mode = 'paused' | 'immediate' | 'idle' | 'active' | 'failed';

const BURST_MS = 150;
const ACTIVE_MS = 5000;
const IDLE_MS = 60_000;

/** Each completed check supplies a new snapshot. Keep one trailing hint if an update arrives during a check or user action. */
export const useMatrixDevicesRefresh = <T>(snapshot: T, mode: Mode, check: (snapshot: T, stopped: () => boolean) => Promise<void>) => {
	const { onMatrixWake } = useMatrixClient();
	const refresh = useStableCallback(check);
	const pending = useRef(false);
	const retry = useRef(ACTIVE_MS);

	useEffect(() => {
		let stopped = false;
		let running = mode === 'paused';
		let timer: number | undefined;

		const run = () => {
			if (running) {
				pending.current = true;
				return;
			}
			clearTimeout(timer);
			// A continuation of an earlier action cannot acknowledge a hint received during that action.
			if (mode !== 'immediate') pending.current = false;
			running = true;
			void refresh(snapshot, () => stopped);
		};
		const unsubscribe = onMatrixWake(() => {
			if (pending.current) return;
			pending.current = true;
			if (!running) {
				clearTimeout(timer);
				timer = window.setTimeout(run, BURST_MS);
			}
		});
		globalThis.addEventListener('online', run);
		if (mode === 'immediate') {
			run();
		} else if (!running) {
			const interval = mode === 'active' ? ACTIVE_MS : IDLE_MS;
			const delay = mode === 'failed' ? retry.current : interval;
			retry.current = mode === 'failed' ? Math.min(delay * 2, 120_000) : ACTIVE_MS;
			timer = window.setTimeout(run, pending.current ? BURST_MS : delay);
		}
		return () => {
			stopped = true;
			unsubscribe();
			globalThis.removeEventListener('online', run);
			clearTimeout(timer);
		};
	}, [mode, onMatrixWake, refresh, snapshot]);
};
