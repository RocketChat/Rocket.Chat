import { css } from '@rocket.chat/css-in-js';
import {
	IconButton,
	ItemActions,
	ItemDescription,
	ItemLink,
	ItemMedia,
	ItemTitle,
	ToastBarClose,
	ToastBarMessage,
	ToastBarSurface,
	useStyle,
} from '@rocket.chat/fuselage';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { UserAvatar } from '@rocket.chat/ui-avatar';
import { useMergedRefsV2 } from '@rocket.chat/ui-client';
import { useContext, useEffect, useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { CallMessagePreviewListContext } from './CallMessagePreviewListContext.js';
import { useSwipeToDismiss } from '../../hooks/useSwipeToDismiss.js';
import { MESSAGE_PREVIEW_VISIBLE_MS } from '../../lib/constants.js';

/* Without it the browser takes a sideways drag for its own gestures and cancels the swipe. Scrolling and zooming stay its own. */
const swipeStyles = css`
	touch-action: pan-y pinch-zoom;
`;

export type CallMessagePreviewProps = {
	username: string;
	name: string;
	text: string;
	/** For a window with little room over the call, such as a phone's: smaller, and swiped away by touch. */
	compact?: boolean;
	/** While true the preview stays; letting go gives it its whole time again. */
	held: boolean;
	onOpen: () => void;
	/** Also called when a compact preview is swiped away. */
	onDismiss: () => void;
	onExpire: () => void;
};

/**
 * One chat message previewed over the call for a while, as an item of `CallMessagePreviewList`. Leaving with the
 * focus, it hands the focus to the preview next to it.
 */
const CallMessagePreview = ({ username, name, text, compact = false, held, onOpen, onDismiss, onExpire }: CallMessagePreviewProps) => {
	const { t } = useTranslation();
	const { registerPreview } = useContext(CallMessagePreviewListContext);
	const expire = useStableCallback(onExpire);

	const previewRef = useRef<HTMLElement>(null);
	const openRef = useRef<HTMLButtonElement>(null);
	const swipeRef = useSwipeToDismiss(onDismiss);
	const surfaceRef = useMergedRefsV2(previewRef, compact ? swipeRef : undefined);
	const swipeClassName = useStyle(swipeStyles);

	useLayoutEffect(() => {
		const entry = {
			hasFocus: () => !!previewRef.current?.contains(previewRef.current.ownerDocument.activeElement),
			focus: () => {
				openRef.current?.focus();
				return !!openRef.current;
			},
		};
		return registerPreview(entry);
	}, [registerPreview]);

	useEffect(() => {
		if (held) {
			return;
		}

		const timer = setTimeout(expire, MESSAGE_PREVIEW_VISIBLE_MS);
		return () => clearTimeout(timer);
	}, [held, expire]);

	const dismissLabel = t('Dismiss_message_from_name', { name });

	return (
		<ToastBarSurface
			is='li'
			ref={surfaceRef}
			interactive
			inset={compact ? 'sm' : undefined}
			insetBlock={compact ? 'sm' : undefined}
			align={compact ? 'center' : undefined}
			className={compact ? swipeClassName : undefined}
		>
			<ItemMedia>
				<UserAvatar username={username} size={compact ? 'x28' : 'x36'} />
			</ItemMedia>
			{/* Not a live region: one around the button reads it out with the message, which the list announces on its own. */}
			<ToastBarMessage role='none'>
				<ItemTitle>
					<ItemLink is='button' ref={openRef} aria-label={t('Chat_message_from_name', { name, message: text })} onPress={onOpen}>
						{name}
					</ItemLink>
				</ItemTitle>
				<ItemDescription size='large'>{text}</ItemDescription>
			</ToastBarMessage>
			{compact ? (
				// A larger button than `ToastBarClose`'s, for the touch screens the compact layout is for.
				<ItemActions>
					<IconButton icon='cross' size='small' aria-label={dismissLabel} onPress={onDismiss} />
				</ItemActions>
			) : (
				<ToastBarClose label={dismissLabel} onClose={onDismiss} />
			)}
		</ToastBarSurface>
	);
};

export default CallMessagePreview;
