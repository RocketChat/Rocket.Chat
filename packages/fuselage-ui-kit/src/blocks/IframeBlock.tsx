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

// Bursts a page may send before the host starts dropping its actions, and how fast that allowance comes back.
const actionBurst = 10;
const actionRefillMs = 1000;

const clampHeight = (height: number) => Math.min(maxHeight, Math.max(minHeight, Math.round(height)));

type FrameTarget = {
	src: string;
	sandbox: string;
	/** Origin the page's messages come from, and the target origin for messages to it. */
	origin: string;
	targetOrigin: string;
};

const sandboxFlags = 'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads';

// Pages from another origin keep it, so they can use their own storage. Pages an app serves from the workspace lose
// their origin instead: with it they could reach out of the sandbox into the workspace.
const getFrameTarget = (url: string): FrameTarget | undefined => {
	try {
		if (url.startsWith('/api/apps/public/')) {
			const { href, origin, pathname } = new URL(url, window.location.href);
			if (origin !== window.location.origin || !pathname.startsWith('/api/apps/public/')) {
				return undefined;
			}
			return { src: href, sandbox: sandboxFlags, origin: 'null', targetOrigin: '*' };
		}

		const { href, protocol, origin } = new URL(url);
		if (protocol !== 'https:' || origin === window.location.origin) {
			return undefined;
		}
		return { src: href, sandbox: `${sandboxFlags} allow-same-origin`, origin, targetOrigin: origin };
	} catch {
		return undefined;
	}
};

const fitsInBridge = (value: unknown) => {
	try {
		return (JSON.stringify(value) ?? '').length <= UiKit.IFRAME_BRIDGE_MAX_VALUE_LENGTH;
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

/** Embeds an app page and relays data between it and the app. */
const IframeBlock = ({ className, block, fill = false }: IframeBlockProps) => {
	const { action, updateState, appId: appIdFromContext, viewId, rid } = useContext(UiKitContext);
	const frameRef = useRef<HTMLIFrameElement>(null);
	const [height, setHeight] = useState(() => clampHeight(block.height ?? defaultHeight));
	const allowance = useRef({ tokens: actionBurst, refilledAt: Date.now() });

	useEffect(() => {
		setHeight(clampHeight(block.height ?? defaultHeight));
	}, [block.height]);

	const target = useMemo(() => getFrameTarget(block.url), [block.url]);
	const appId = block.appId || appIdFromContext || 'core';
	const { actionId } = block;
	const blockId = block.blockId ?? actionId ?? 'iframe';
	// A view update carries a new copy of `data` even when it did not change; only a different value is posted again.
	const dataKey = useMemo(() => serialize(block.data), [block.data]);

	const postData = useStableCallback(() => {
		const frameWindow = frameRef.current?.contentWindow;
		if (!frameWindow || !target) {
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

	const takeActionToken = () => {
		const now = Date.now();
		const bucket = allowance.current;
		const refill = Math.floor((now - bucket.refilledAt) / actionRefillMs);
		if (refill > 0) {
			bucket.tokens = Math.min(actionBurst, bucket.tokens + refill);
			bucket.refilledAt = now;
		}

		if (bucket.tokens <= 0) {
			return false;
		}

		bucket.tokens -= 1;
		return true;
	};

	const handleMessage = useStableCallback((event: MessageEvent) => {
		if (!target || event.origin !== target.origin || event.source !== frameRef.current?.contentWindow) {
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
				if (!actionId || !fitsInBridge(message.value)) {
					return;
				}
				void updateState?.({ blockId, appId, actionId, value: message.value, viewId }, undefined as never);
				return;

			case 'action':
				if (!actionId || !fitsInBridge(message.value) || !takeActionToken()) {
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
				allow={block.allow?.join('; ')}
				sandbox={target.sandbox}
				referrerPolicy='strict-origin-when-cross-origin'
				onLoad={postData}
				style={{ width: '100%', height: fill ? '100%' : height, flexGrow: fill ? 1 : undefined, border: 0, display: 'block' }}
			/>
		</Box>
	);
};

export default memo(IframeBlock);
