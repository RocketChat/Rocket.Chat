import { Box } from '@rocket.chat/fuselage';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import * as UiKit from '@rocket.chat/ui-kit';
import { useContext, useEffect, useMemo, useRef, useState } from 'react';

import type { IframeBlockProps } from './IframeBlock';
import { UiKitContext } from '../contexts/UiKitContext';

const defaultHeight = 320;
const minHeight = 40;
const maxHeight = 4000;

// Messages a page may burst before the host starts dropping them, and how fast that allowance comes back.
const bridgeBurst = 10;
const bridgeRefillMs = 1000;

const clampHeight = (height: number) => Math.min(maxHeight, Math.max(minHeight, Math.round(height)));

export type FrameTarget = {
	src: string;
	sandbox: string;
	/** Origin the page's messages come from, and the target origin for messages to it. */
	origin: string;
	targetOrigin: string;
	/** The page has no origin of its own, so only the bridge token tells it apart from a page the frame navigates to. */
	opaque: boolean;
};

const createToken = () => {
	const bytes = new Uint8Array(16);
	crypto.getRandomValues(bytes);
	return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
};

const withToken = (src: string, token: string) => {
	const url = new URL(src);
	const param = `${UiKit.IFRAME_BRIDGE_TOKEN_PARAM}=${token}`;
	url.hash = url.hash ? `${url.hash.slice(1)}&${param}` : param;
	return url.href;
};

const utf8Length = (text: string) => {
	let length = 0;
	for (const char of text) {
		const codePoint = char.codePointAt(0) ?? 0;
		if (codePoint < 0x80) {
			length += 1;
		} else if (codePoint < 0x800) {
			length += 2;
		} else if (codePoint < 0x10000) {
			length += 3;
		} else {
			length += 4;
		}
	}
	return length;
};

const fitsInBridge = (value: unknown) => {
	try {
		const json = JSON.stringify(value) ?? '';
		// Every UTF-16 code unit takes at least one byte, so a longer string cannot fit.
		return json.length <= UiKit.IFRAME_BRIDGE_MAX_VALUE_BYTES && utf8Length(json) <= UiKit.IFRAME_BRIDGE_MAX_VALUE_BYTES;
	} catch {
		return false;
	}
};

const serialize = (value: unknown) => {
	try {
		return JSON.stringify(value ?? null);
	} catch {
		return 'null';
	}
};

type Allowance = { tokens: number; refilledAt: number };

const newAllowance = (): Allowance => ({ tokens: bridgeBurst, refilledAt: Date.now() });

const takeToken = (allowance: Allowance) => {
	const now = Date.now();
	const intervals = Math.floor((now - allowance.refilledAt) / bridgeRefillMs);
	if (intervals > 0) {
		allowance.tokens = Math.min(bridgeBurst, allowance.tokens + intervals);
		// Keep the part of an interval that has already passed, unless the allowance is full.
		allowance.refilledAt = allowance.tokens === bridgeBurst ? now : allowance.refilledAt + intervals * bridgeRefillMs;
	}

	if (allowance.tokens <= 0) {
		return false;
	}

	allowance.tokens -= 1;
	return true;
};

type IframeBlockFrameProps = IframeBlockProps & { target: FrameTarget };

/** The frame of one page, and the bridge to the document that proves it is the one loaded. */
const IframeBlockFrame = ({ className, block, fill = false, target }: IframeBlockFrameProps) => {
	const { action, updateState, appId: appIdFromContext, viewId, rid } = useContext(UiKitContext);
	const frameRef = useRef<HTMLIFrameElement>(null);
	const portRef = useRef<MessagePort | null>(null);
	const [height, setHeight] = useState(() => clampHeight(block.height ?? defaultHeight));
	const allowances = useRef({ ready: newAllowance(), action: newAllowance(), state: newAllowance() });
	const [token] = useState(() => (target.opaque ? createToken() : undefined));
	const src = useMemo(() => (token ? withToken(target.src, token) : target.src), [target.src, token]);

	useEffect(() => {
		setHeight(clampHeight(block.height ?? defaultHeight));
	}, [block.height]);

	const appId = block.appId || appIdFromContext || 'core';
	const { actionId } = block;
	const blockId = block.blockId || actionId || 'iframe';
	// A view update carries a new copy of `data` even when it did not change; only a different value is posted again.
	const dataKey = useMemo(() => serialize(block.data), [block.data]);

	// Data only goes over the port handed to the document that proved it is the one the host loaded.
	const postData = useStableCallback(() => {
		const message: UiKit.IframeBridgeDataMessage = {
			source: UiKit.IFRAME_BRIDGE_SOURCE,
			type: 'data',
			data: block.data ?? null,
			context: { appId, blockId, actionId, viewId, rid },
		};
		portRef.current?.postMessage(message);
	});

	useEffect(() => {
		postData();
	}, [dataKey, postData]);

	const handlePortMessage = useStableCallback((event: MessageEvent) => {
		const message = event.data;
		if (!UiKit.isIframeBridgePageMessage(message)) {
			return;
		}

		switch (message.type) {
			case 'resize':
				if (!fill) {
					setHeight(clampHeight(message.height));
				}
				return;

			case 'state':
				if (!actionId || !fitsInBridge(message.value) || !takeToken(allowances.current.state)) {
					return;
				}
				void updateState?.({ blockId, appId, actionId, value: message.value, viewId }, undefined as never);
				return;

			case 'action':
				if (!actionId || !fitsInBridge(message.value) || !takeToken(allowances.current.action)) {
					return;
				}
				void action({ blockId, appId, actionId, value: message.value, viewId }, undefined as never);
		}
	});

	const handleWindowMessage = useStableCallback((event: MessageEvent) => {
		const frameWindow = frameRef.current?.contentWindow;
		if (!frameWindow || event.source !== frameWindow || event.origin !== target.origin) {
			return;
		}

		const message = event.data;
		if (!UiKit.isIframeBridgePageMessage(message) || message.type !== 'ready') {
			return;
		}

		if ((token && message.token !== token) || !takeToken(allowances.current.ready)) {
			return;
		}

		// A new port per `ready`: whatever held the previous one, such as a document the frame navigated away from, loses it.
		portRef.current?.close();
		const channel = new MessageChannel();
		channel.port1.onmessage = handlePortMessage;
		portRef.current = channel.port1;

		const connect: UiKit.IframeBridgeConnectMessage = { source: UiKit.IFRAME_BRIDGE_SOURCE, type: 'connect' };
		frameWindow.postMessage(connect, target.targetOrigin, [channel.port2]);
		postData();
	});

	useEffect(() => {
		window.addEventListener('message', handleWindowMessage);
		return () => window.removeEventListener('message', handleWindowMessage);
	}, [handleWindowMessage]);

	useEffect(
		() => () => {
			portRef.current?.close();
			portRef.current = null;
		},
		[],
	);

	return (
		<Box
			className={className}
			width='full'
			display='flex'
			flexDirection='column'
			flexGrow={fill ? 1 : undefined}
			height={fill ? 'full' : undefined}
		>
			<iframe
				ref={frameRef}
				src={src}
				title={block.title}
				// An opaque origin never matches a permissions policy allowlist, so features are only delegated to pages with one.
				allow={target.opaque ? undefined : block.allow?.join('; ')}
				sandbox={target.sandbox}
				referrerPolicy='strict-origin-when-cross-origin'
				style={{ width: '100%', height: fill ? '100%' : height, flexGrow: fill ? 1 : undefined, border: 0, display: 'block' }}
			/>
		</Box>
	);
};

export default IframeBlockFrame;
