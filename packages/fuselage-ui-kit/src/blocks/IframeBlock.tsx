import { Box } from '@rocket.chat/fuselage';
import type * as UiKit from '@rocket.chat/ui-kit';
import { memo, useContext, useMemo } from 'react';

import IframeBlockFrame from './IframeBlockFrame';
import type { FrameTarget } from './IframeBlockFrame';
import { UiKitContext } from '../contexts/UiKitContext';
import type { BlockProps } from '../utils/BlockProps';

export type IframeBlockProps = BlockProps<UiKit.IframeBlock> & {
	/** Makes the frame take all the height of its container instead of `block.height`. */
	fill?: boolean;
};

const sandboxFlags = 'allow-scripts allow-forms allow-popups allow-downloads';

// Pages from another origin keep it, and their popups may leave the sandbox. Pages an app serves from the workspace
// lose their origin instead, and so do their popups: with it they could reach out of the sandbox into the workspace.
// The server also sandboxes app endpoints loaded in any frame, so a page that keeps its origin cannot navigate the
// frame to one and gain the workspace origin.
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
		return {
			src: href,
			sandbox: `${sandboxFlags} allow-same-origin allow-popups-to-escape-sandbox`,
			origin,
			targetOrigin: origin,
			opaque: false,
		};
	} catch {
		return undefined;
	}
};

/** Embeds an app page and relays data between it and the app. */
const IframeBlock = ({ className, block, fill = false, ...props }: IframeBlockProps) => {
	const { appId: appIdFromContext } = useContext(UiKitContext);
	const target = useMemo(() => getFrameTarget(block.url, block.appId || appIdFromContext), [block.url, block.appId, appIdFromContext]);

	if (!target) {
		return (
			<Box className={className} padding={16} borderRadius='medium' backgroundColor='surface-tint' color='hint' fontScale='p2'>
				{block.title}
			</Box>
		);
	}

	// A new frame for every URL, so nothing meant for one page can reach the page it replaces.
	return <IframeBlockFrame key={target.src} className={className} block={block} fill={fill} target={target} {...props} />;
};

export default memo(IframeBlock);
