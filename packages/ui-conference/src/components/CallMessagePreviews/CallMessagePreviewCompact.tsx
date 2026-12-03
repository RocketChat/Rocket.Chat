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
import { useMergedRefsV2 } from '@rocket.chat/ui-client';
import type { ReactNode, Ref } from 'react';

import { useSwipeToDismiss } from '../../hooks/useSwipeToDismiss.js';

/* Without it the browser takes a sideways drag for its own gestures and cancels the swipe. */
const swipeStyles = css`
	touch-action: pan-y;
`;

export type CallMessagePreviewCompactProps = {
	avatar: ReactNode;
	name: string;
	text: string;
	openLabel: string;
	dismissLabel: string;
	onOpen: () => void;
	/** Also called when the preview is swiped away. */
	onDismiss: () => void;
	ref?: Ref<HTMLElement>;
	openButtonRef?: Ref<HTMLElement>;
};

/** One chat message previewed over the call in a window with little room over it, as an item of `CallMessagePreviewList`. */
const CallMessagePreviewCompact = ({
	avatar,
	name,
	text,
	openLabel,
	dismissLabel,
	onOpen,
	onDismiss,
	ref,
	openButtonRef,
}: CallMessagePreviewCompactProps) => {
	const swipeRef = useSwipeToDismiss(onDismiss);
	const surfaceRef = useMergedRefsV2(ref, swipeRef);
	const swipeClassName = useStyle(swipeStyles);

	return (
		<ToastBarSurface is='li' ref={surfaceRef} interactive inset='sm' insetBlock='sm' align='center' className={swipeClassName}>
			<ItemMedia>{avatar}</ItemMedia>
			<ItemContent>
				<ItemTitle>
					<ItemLink is='button' ref={openButtonRef} aria-label={openLabel} onPress={onOpen}>
						{name}
					</ItemLink>
				</ItemTitle>
				<ItemDescription size='large'>{text}</ItemDescription>
			</ItemContent>
			{/* Not `ToastBarClose`: its button is too small a target for the touch screens this variant is for. */}
			<ItemActions>
				<IconButton icon='cross' size='small' aria-label={dismissLabel} onPress={onDismiss} />
			</ItemActions>
		</ToastBarSurface>
	);
};

export default CallMessagePreviewCompact;
