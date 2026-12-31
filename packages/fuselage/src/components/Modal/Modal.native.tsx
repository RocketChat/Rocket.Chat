import type { ReactNode } from 'react';

import { Icon, Overlay, Pressable, ScrollArea, styled, Text, View } from '../../primitives';

export type ModalProps = {
	open?: boolean;
	onClose?: () => void;
	children?: ReactNode;
};

const ModalBackdropFrame = styled(View, {
	flex: 1,
	alignItems: 'center',
	justifyContent: 'center',
	padding: 16,
	backgroundColor: 'rcx-surface-overlay',
});

const ModalFrame = styled(View, {
	width: '100%',
	maxWidth: 480,
	maxHeight: '90%',
	borderRadius: 'medium',
	backgroundColor: 'rcx-surface-light',
	overflow: 'hidden',
});

const ModalHeaderFrame = styled(View, {
	flexDirection: 'row',
	alignItems: 'center',
	paddingHorizontal: 24,
	paddingVertical: 16,
	borderBottomWidth: 1,
	borderBottomColor: 'rcx-stroke-extra-light',
});

const ModalContentFrame = styled(View, {
	padding: 24,
});

const ModalFooterFrame = styled(View, {
	flexDirection: 'row',
	justifyContent: 'flex-end',
	gap: 8,
	paddingHorizontal: 24,
	paddingVertical: 16,
	borderTopWidth: 1,
	borderTopColor: 'rcx-stroke-extra-light',
});

const ModalTitleFrame = styled(Text, {
	flex: 1,
	fontSize: '1rem',
	lineHeight: '1.5rem',
	fontWeight: '700',
	color: 'rcx-font-titles-labels',
});

const ModalCloseFrame = styled(View, {
	hitSlop: 8,
});

const ModalHeroFrame = styled(View, {
	alignItems: 'center',
	justifyContent: 'center',
	paddingTop: 24,
});

function Modal({ open = true, onClose, children }: ModalProps) {
	return (
		<Overlay open={open} animation='fade' onDismiss={onClose}>
			<ModalBackdropFrame>
				<ModalFrame role='dialog' aria-modal>
					{children}
				</ModalFrame>
			</ModalBackdropFrame>
		</Overlay>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function ModalHeader({ children }: { children?: ReactNode }) {
	return <ModalHeaderFrame>{children}</ModalHeaderFrame>;
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function ModalContent({ children }: { children?: ReactNode }) {
	return (
		<ScrollArea>
			<ModalContentFrame>{children}</ModalContentFrame>
		</ScrollArea>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function ModalFooter({ children }: { children?: ReactNode }) {
	return <ModalFooterFrame>{children}</ModalFooterFrame>;
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function ModalTitle({ children }: { children?: ReactNode }) {
	return <ModalTitleFrame role='heading'>{children}</ModalTitleFrame>;
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function ModalClose({ onPress }: { onPress?: () => void }) {
	return (
		<Pressable press={{ 'role': 'button', 'aria-label': 'Close', 'onPress': () => onPress?.() }} frame>
			<ModalCloseFrame>
				<Icon name='cross' size='x20' color='rcx-font-hint' />
			</ModalCloseFrame>
		</Pressable>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function ModalHero({ children }: { children?: ReactNode }) {
	return <ModalHeroFrame>{children}</ModalHeroFrame>;
}

export default Object.assign(Modal, {
	Header: ModalHeader,
	Content: ModalContent,
	Footer: ModalFooter,
	Title: ModalTitle,
	Close: ModalClose,
	Hero: ModalHero,
	Backdrop: View,
});
