import { css } from '@rocket.chat/css-in-js';
import {
	IconButton,
	ItemActions,
	ItemContent,
	ItemDescription,
	ItemLink,
	ItemMedia,
	ItemTitle,
	ToastBarSurface,
	useStyle,
} from '@rocket.chat/fuselage';
import { UserAvatar } from '@rocket.chat/ui-avatar';
import { useMergedRefsV2 } from '@rocket.chat/ui-client';
import type { Ref } from 'react';
import { useTranslation } from 'react-i18next';

import { useSwipeToDismiss } from '../../hooks/useSwipeToDismiss.js';

/* Without it the browser takes a sideways drag for its own gestures and cancels the swipe. */
const swipeStyles = css`
	touch-action: pan-y;
`;

export type CallMessagePreviewProps = {
	username: string;
	name: string;
	text: string;
	/** For a window with little room over the call, such as a phone's: smaller, and swiped away by touch. */
	compact?: boolean;
	onOpen: () => void;
	/** Also called when a compact preview is swiped away. */
	onDismiss: () => void;
	ref?: Ref<HTMLElement>;
	openButtonRef?: Ref<HTMLElement>;
};

/**
 * One chat message previewed over the call, as an item of `CallMessagePreviewList`. Both layouts render the same
 * elements, so a window crossing between them keeps the preview and the focus inside it.
 */
const CallMessagePreview = ({ username, name, text, compact = false, onOpen, onDismiss, ref, openButtonRef }: CallMessagePreviewProps) => {
	const { t } = useTranslation();
	const swipeRef = useSwipeToDismiss(onDismiss);
	const surfaceRef = useMergedRefsV2(ref, compact ? swipeRef : undefined);
	const swipeClassName = useStyle(swipeStyles);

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
			<ItemContent>
				<ItemTitle>
					<ItemLink is='button' ref={openButtonRef} aria-label={t('Chat_message_from_name', { name, message: text })} onPress={onOpen}>
						{name}
					</ItemLink>
				</ItemTitle>
				<ItemDescription size='large'>{text}</ItemDescription>
			</ItemContent>
			{/* `ToastBarClose`'s parts, so the compact layout can enlarge the button for the touch screens it is for. */}
			<ItemActions>
				<IconButton
					icon='cross'
					size={compact ? 'small' : 'mini'}
					aria-label={t('Dismiss_message_from_name', { name })}
					onPress={onDismiss}
				/>
			</ItemActions>
		</ToastBarSurface>
	);
};

export default CallMessagePreview;
