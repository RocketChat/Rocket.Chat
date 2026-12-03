import { Box } from '@rocket.chat/fuselage';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import * as UiKit from '@rocket.chat/ui-kit';
import { memo, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { UiKitContext } from '../contexts/UiKitContext';
import type { BlockProps } from '../utils/BlockProps';

export type IframeBlockProps = BlockProps<UiKit.IframeBlock> & {
	/** Makes the frame take all the height of its container instead of `block.height`. */
	fill?: boolean;
};

const defaultHeight = 320;
const minHeight = 40;
const maxHeight = 4000;

// Messages a page may burst before the host starts dropping them, and how fast that allowance comes back.
const bridgeBurst = 10;
const bridgeRefillMs = 1000;

const clampHeight = (height: number) => Math.min(maxHeight, Math.max(minHeight, Math.round(height)));

type FrameTarget = {
	src: string;
	sandbox: string;
	/** Origin the page's messages come from, and the target origin for messages to it. */
	origin: string;
	targetOrigin: string;
	/** The page has no origin of its own, so the host cannot tell it apart from a page the frame navigates to. */
	opaque: boolean;
};

const sandboxFlags = 'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads';

// Pages from another origin keep it. Pages an app serves from the workspace lose their origin instead: with it they
// could reach out of the sandbox into the workspace. The server sandboxes app endpoints loaded in any frame too, so a
// page that keeps its origin cannot navigate the frame to one and gain the workspace origin.
const getFrameTarget = (url: string, appId: string | undefined): FrameTarget | undefined => {
	try {
		if (url.startsWith('/api/apps/public/')) {
			const ownPath = appId ? `/api/apps/public/${encodeURIComponent(appId)}/` : undefined;
			const { href, origin, pathname } = new URL(url, window.location.href);
			if (!ownPath || origin !== window.location.origin || !pathname.startsWith(ownPath)) {
				return undefined;
			}
			return { src: href, sandbox: sandboxFlags, origin: 'null', targetOrigin: '*', opaque: true };
		}

		const { href, protocol, origin } = new URL(url);
		if (protocol !== 'https:' || origin === window.location.origin) {
			return undefined;
		}
		return { src: href, sandbox: `${sandboxFlags} allow-same-origin`, origin, targetOrigin: origin, opaque: false };
	} catch {
		return undefined;
	}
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

/** Embeds an app page and relays data between it and the app. */
const IframeBlock = ({ className, block, fill = false }: IframeBlockProps) => {
	const { action, updateState, appId: appIdFromContext, viewId, rid } = useContext(UiKitContext);
	const frameRef = useRef<HTMLIFrameElement>(null);
	const [height, setHeight] = useState(() => clampHeight(block.height ?? defaultHeight));
	const actionAllowance = useRef<Allowance>(newAllowance());
	const stateAllowance = useRef<Allowance>(newAllowance());
	// Loads of the current `src`. A second one means the page navigated, so the frame may hold another document.
	const loads = useRef(0);

	useEffect(() => {
		setHeight(clampHeight(block.height ?? defaultHeight));
	}, [block.height]);

	const appId = block.appId || appIdFromContext || 'core';
	const target = useMemo(() => getFrameTarget(block.url, block.appId || appIdFromContext), [block.url, block.appId, appIdFromContext]);
	const { actionId } = block;
	const blockId = block.blockId || actionId || 'iframe';

	useEffect(() => {
		loads.current = 0;
	}, [target?.src]);

	// An opaque page is told apart from what it navigates to only by counting loads, so the bridge stops after the first.
	const isBridgeOpen = () => !target?.opaque || loads.current <= 1;
	// A view update carries a new copy of `data` even when it did not change; only a different value is posted again.
	const dataKey = useMemo(() => serialize(block.data), [block.data]);

	const postData = useStableCallback(() => {
		const frameWindow = frameRef.current?.contentWindow;
		if (!frameWindow || !target || !isBridgeOpen()) {
			return;
		}

		const message: UiKit.IframeBridgeHostMessage = {
			source: UiKit.IFRAME_BRIDGE_SOURCE,
			type: 'data',
			data: block.data ?? null,
			context: { appId, blockId, actionId, viewId, rid },
		};
		frameWindow.postMessage(message, target.targetOrigin);
	});

	useEffect(() => {
		postData();
	}, [dataKey, postData]);

	const handleLoad = useStableCallback(() => {
		loads.current += 1;
		postData();
	});

	const handleMessage = useStableCallback((event: MessageEvent) => {
		if (!target || event.origin !== target.origin || event.source !== frameRef.current?.contentWindow || !isBridgeOpen()) {
			return;
		}

		const message = event.data;
		if (!UiKit.isIframeBridgePageMessage(message)) {
			return;
		}

		switch (message.type) {
			case 'ready':
				postData();
				return;

			case 'resize':
				if (!fill) {
					setHeight(clampHeight(message.height));
				}
				return;

			case 'state':
				if (!actionId || !fitsInBridge(message.value) || !takeToken(stateAllowance.current)) {
					return;
				}
				void updateState?.({ blockId, appId, actionId, value: message.value, viewId }, undefined as never);
				return;

			case 'action':
				if (!actionId || !fitsInBridge(message.value) || !takeToken(actionAllowance.current)) {
					return;
				}
				void action({ blockId, appId, actionId, value: message.value, viewId }, undefined as never);
		}
	});

	useEffect(() => {
		window.addEventListener('message', handleMessage);
		return () => window.removeEventListener('message', handleMessage);
	}, [handleMessage]);

	if (!target) {
		return (
			<Box className={className} padding={16} borderRadius='medium' backgroundColor='surface-tint' color='hint' fontScale='p2'>
				{block.title}
			</Box>
		);
	}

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
				src={target.src}
				title={block.title}
				// An opaque origin never matches a permissions policy allowlist, so features are only delegated to pages with one.
				allow={target.opaque ? undefined : block.allow?.join('; ')}
				sandbox={target.sandbox}
				referrerPolicy='strict-origin-when-cross-origin'
				onLoad={handleLoad}
				style={{ width: '100%', height: fill ? '100%' : height, flexGrow: fill ? 1 : undefined, border: 0, display: 'block' }}
			/>
		</Box>
	);
};

export default memo(IframeBlock);
