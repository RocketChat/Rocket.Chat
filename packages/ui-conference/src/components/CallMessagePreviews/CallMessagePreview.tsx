import { ItemContent, ItemDescription, ItemLink, ItemMedia, ItemTitle, ToastBarClose, ToastBarSurface } from '@rocket.chat/fuselage';
import type { ReactNode, Ref } from 'react';

export type CallMessagePreviewProps = {
	avatar: ReactNode;
	name: string;
	text: string;
	openLabel: string;
	dismissLabel: string;
	onOpen: () => void;
	onDismiss: () => void;
	ref?: Ref<HTMLElement>;
	openButtonRef?: Ref<HTMLElement>;
};

/** One chat message previewed over the call, as an item of `CallMessagePreviewList`. */
const CallMessagePreview = ({
	avatar,
	name,
	text,
	openLabel,
	dismissLabel,
	onOpen,
	onDismiss,
	ref,
	openButtonRef,
}: CallMessagePreviewProps) => (
	<ToastBarSurface is='li' ref={ref} interactive>
		<ItemMedia>{avatar}</ItemMedia>
		<ItemContent>
			<ItemTitle>
				<ItemLink is='button' ref={openButtonRef} aria-label={openLabel} onPress={onOpen}>
					{name}
				</ItemLink>
			</ItemTitle>
			<ItemDescription size='large'>{text}</ItemDescription>
		</ItemContent>
		<ToastBarClose label={dismissLabel} onClose={onDismiss} />
	</ToastBarSurface>
);

export default CallMessagePreview;
