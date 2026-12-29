import type { IRoom } from '@rocket.chat/core-typings';
import type { VerificationAction, VerificationState } from '@rocket.chat/e2ee-matrix/MatrixClient';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { useCurrentModal } from '@rocket.chat/ui-contexts';
import { focusManager } from '@tanstack/react-query';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { useMatrixClient } from '../client/MatrixClientContext.js';
import { useMatrixDevicesRefresh } from '../devices/useMatrixDevicesRefresh.js';
import { readMatrixQr } from './matrixVerificationQr.js';

export type MatrixVerificationView = {
	state?: VerificationState;
	completed?: boolean;
	error?: 'image' | 'verification';
};

const isVerified = (state?: VerificationState) => state?.phase === 'done' && state.verified;

export type MatrixVerificationIntent = VerificationAction | { type: 'file'; file: File; flowId: string };

type MatrixVerificationDm = { room: IRoom; peer: string; onTrustLost: () => void; embedded: boolean };

// A send can finish after the dialog closes. Never cancel a replacement invitation.
const interruptedFlow = (action: VerificationAction, result: VerificationState) => {
	if (result.phase === 'incoming') return;
	switch (action.type) {
		case 'requestRoom':
			return result.phase === 'requested' ? result.flowId : undefined;
		case 'accept':
		case 'sas':
		case 'confirm':
			return result.flowId === action.flowId ? result.flowId : undefined;
	}
};

const nextView = (
	previous: MatrixVerificationView | undefined,
	action: VerificationAction,
	state: VerificationState,
): MatrixVerificationView => {
	const phase = previous?.state?.phase;
	const compared = phase === 'sas' || phase === 'waiting' || phase === 'scanned';
	const completed = isVerified(state) && (compared || previous?.completed);
	const keepImageError = action.type === 'poll' && previous?.error === 'image' && state.phase === 'ready';
	return { state, completed, error: keepImageError ? 'image' : undefined };
};

export const useMatrixVerification = (userId: string, onVerified: () => void, dm?: MatrixVerificationDm) => {
	const { verifyMatrixIdentity } = useMatrixClient();
	const initialPeer = dm?.peer ?? userId;
	const focused = useSyncExternalStore(focusManager.subscribe, () => focusManager.isFocused());
	const modal = useCurrentModal();
	const visible = focused && (!!dm || !modal);
	const [peer, setPeer] = useState(initialPeer);
	const [view, setView] = useState<MatrixVerificationView>({});
	const [busy, setBusy] = useState(false);
	const revision = useRef(0);
	const interrupted = useRef(false);
	const { state, error } = view;
	const active = !!state && state.phase !== 'idle' && state.phase !== 'done' && state.phase !== 'cancelled';

	const run = useStableCallback(async (action: MatrixVerificationIntent, target = peer, background = false) => {
		revision.current += 1;
		const request = revision.current;
		if (target !== peer) {
			setPeer(target);
			setView({});
		}
		if (!background) {
			setBusy(true);
		}

		let result: VerificationState;
		try {
			if (action.type === 'file') {
				const bytes = await readMatrixQr(action.file);
				if (request !== revision.current) {
					return;
				}
				action = { type: 'scan', bytes, flowId: action.flowId };
			}
			result = await (dm ? verifyMatrixIdentity(target, action, dm.room) : verifyMatrixIdentity(target, action));
			if (dm && interrupted.current) {
				const flowId = interruptedFlow(action, result);
				if (flowId) await verifyMatrixIdentity(target, { type: 'cancel', flowId }, dm.room);
			}
		} catch {
			if (request === revision.current) {
				setView({ state: target === peer ? state : undefined, error: action.type === 'file' ? 'image' : 'verification' });
				if (!error && state?.trustedIdentity) dm?.onTrustLost();
			}
			return;
		} finally {
			if (request === revision.current) {
				setBusy(false);
			}
		}

		if (request !== revision.current) {
			return;
		}
		setView(nextView(target === peer ? view : undefined, action, result));
		if (state?.trustedIdentity && !result.trustedIdentity) dm?.onTrustLost();
		if (isVerified(result) && (target !== peer || !isVerified(state))) {
			onVerified();
		}
	});

	useEffect(() => {
		if (!visible) return;
		void run({ type: 'poll' }, dm?.peer);
		return () => {
			revision.current += 1;
		};
	}, [run, visible, dm?.peer]);

	const interrupt = useStableCallback(() => {
		if (busy) {
			interrupted.current = true;
		} else if (active && state.phase !== 'incoming' && state.flowId) {
			void run({ type: 'cancel', flowId: state.flowId }, peer, true);
			revision.current += 1;
		}
	});
	useEffect(() => {
		interrupted.current = false;
		if (dm?.embedded) return interrupt;
	}, [dm?.embedded, interrupt]);

	const activity = active ? 'active' : 'idle';
	const mode = error === 'verification' ? 'failed' : activity;
	useMatrixDevicesRefresh(view, busy || !visible ? 'paused' : mode, () => run({ type: 'poll' }, peer, true));

	return { peer, state, active, busy: busy || !visible, error, run, completed: view.completed };
};
