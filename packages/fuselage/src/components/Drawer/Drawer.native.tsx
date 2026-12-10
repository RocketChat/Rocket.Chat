import { styled, View } from '@tamagui/core';
import { useEffect, useState } from 'react';
import { BackHandler, I18nManager, Pressable, StyleSheet } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';

import { tokens } from '../../tamagui.tokens';
import type { DrawerContract } from './Drawer.contract';

export type DrawerProps = DrawerContract;

type PartsInput = Required<Pick<DrawerContract, 'open' | 'type' | 'position'>> & {
	/** The panel's measured width, which no layout rule gives a native view. */
	width: number;
	rtl: boolean;
};

/**
 * Where the panel sits for a state of the drawer. React Native has no grid track to shrink, so an `inline` drawer gives
 * back its room with a negative margin on its own edge, and an `overlay` one moves by its width. A translation is not
 * mirrored in a right-to-left layout, so the drawer turns it; a margin on the start or the end edge is.
 */
export const drawerParts = ({ open, type, position, width, rtl }: PartsInput) => {
	const shut = open ? 0 : -width;
	const towardTheLeft = (position === 'start') !== rtl;
	const inline = type === 'inline';

	return {
		x: inline || open ? 0 : (towardTheLeft ? -1 : 1) * width,
		marginStart: inline && position === 'start' ? shut : 0,
		marginEnd: inline && position === 'end' ? shut : 0,
		// Until it is measured, a closed drawer has nowhere to go and would show where it stands
		opacity: !open && width === 0 ? 0 : 1,
		modal: type === 'overlay' && open,
		hidden: !open,
	};
};

const DrawerFrame = styled(View, {
	transition: 'drawer',
	flexDirection: 'row',
	flexShrink: 0,
	overflow: 'hidden',
	variants: {
		floating: {
			true: { position: 'absolute', top: 0, bottom: 0, zIndex: tokens.zIndex.overlay },
			false: {},
		},
		position: {
			start: { start: 0 },
			end: { end: 0 },
		},
	},
});

const BackdropFrame = styled(View, {
	flex: 1,
	backgroundColor: 'rcx-surface-overlay',
});

function Drawer({
	open,
	onOpenChange,
	type = 'overlay',
	position = 'start',
	role,
	children,
	testID,
	'aria-label': ariaLabel,
	'aria-labelledby': ariaLabelledBy,
	'aria-describedby': ariaDescribedBy,
}: DrawerProps) {
	const [width, setWidth] = useState(0);
	const overlay = type === 'overlay';
	const { x, marginStart, marginEnd, opacity, modal, hidden } = drawerParts({ open, type, position, width, rtl: I18nManager.isRTL });

	// The back button of Android is what Escape is on the web
	useEffect(() => {
		if (!modal) {
			return;
		}
		// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unresolved in the lint environment
		const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
			onOpenChange?.(false);
			return true;
		});
		// oxlint-disable-next-line typescript/no-unsafe-call, typescript/no-unsafe-return -- react-native types unresolved in the lint environment
		return () => subscription.remove();
	}, [modal, onOpenChange]);

	return (
		<>
			{modal && (
				<Pressable style={StyleSheet.absoluteFill} onPress={() => onOpenChange?.(false)} accessible={false}>
					<BackdropFrame />
				</Pressable>
			)}
			<DrawerFrame
				floating={overlay}
				position={overlay ? position : undefined}
				onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
				testID={testID}
				role={overlay ? 'dialog' : role}
				aria-modal={modal}
				aria-label={ariaLabel}
				aria-labelledby={ariaLabelledBy}
				aria-describedby={ariaDescribedBy}
				aria-hidden={hidden}
				accessibilityViewIsModal={modal}
				x={x}
				marginStart={marginStart}
				marginEnd={marginEnd}
				opacity={opacity}
			>
				{children}
			</DrawerFrame>
		</>
	);
}

export default Drawer;
