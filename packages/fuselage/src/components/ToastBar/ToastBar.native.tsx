import type { ReactNode } from 'react';
import { useId } from 'react';

import { Icon, Pressable, styled, Text, View } from '../../primitives';
import { iconCharacter } from '../../primitives/Icon/iconGlyph';

export type ToastBarProps = {
	variant?: 'info' | 'success' | 'error';
	children?: ReactNode;
	id?: string;
	onClose?: (id: string) => void;
	buttonLabel?: string;
};

const iconNames = {
	info: 'info',
	success: 'checkmark-circled',
	error: 'circle-exclamation',
} as const;

const ToastBarFrame = styled(View, {
	flexDirection: 'row',
	alignItems: 'center',
	gap: 12,
	padding: 16,
	borderRadius: 'medium',
	borderLeftWidth: 4,
	backgroundColor: 'rcx-surface-dark',
	variants: {
		variant: {
			info: { borderLeftColor: 'rcx-status-background-info' },
			success: { borderLeftColor: 'rcx-status-background-success' },
			error: { borderLeftColor: 'rcx-status-background-danger' },
		},
	},
});

// Text rather than an `Icon`, because the accent of a toast is not a font color
const ToastBarGlyph = styled(Text, {
	fontFamily: 'RocketChat',
	fontSize: 20,
	variants: {
		variant: {
			info: { color: 'rcx-status-background-info' },
			success: { color: 'rcx-status-background-success' },
			error: { color: 'rcx-status-background-danger' },
		},
	},
});

const ToastBarText = styled(Text, {
	flex: 1,
	fontSize: '0.875rem',
	lineHeight: '1.25rem',
	color: 'rcx-font-pure-white',
});

const ToastBarCloseFrame = styled(View, {
	hitSlop: 8,
});

function ToastBar({ children, variant = 'info', id, onClose, buttonLabel = 'Dismiss alert' }: ToastBarProps) {
	const uniqueId = useId();

	return (
		<ToastBarFrame role='alert' variant={variant}>
			<ToastBarGlyph variant={variant} aria-hidden>
				{iconCharacter(iconNames[variant])}
			</ToastBarGlyph>
			<ToastBarText>{children}</ToastBarText>
			{onClose && (
				<Pressable press={{ 'role': 'button', 'aria-label': buttonLabel, 'onPress': () => onClose(id || uniqueId) }} frame>
					<ToastBarCloseFrame>
						<Icon name='cross' size='x16' color='pure-white' />
					</ToastBarCloseFrame>
				</Pressable>
			)}
		</ToastBarFrame>
	);
}

export default ToastBar;
