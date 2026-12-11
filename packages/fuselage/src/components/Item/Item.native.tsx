import { useCallback, useMemo, useState } from 'react';
import type { ViewStyle } from 'react-native';
import { Pressable, View } from 'react-native';

import type { ItemProps as WebItemProps } from './Item';
import { paintOf, toneOf } from './Item.frames';
import { ItemContext } from './ItemContext';
import { holdsLines } from './holdsLines';
import { mapPressHandlers } from '../../helpers/mapPressHandlers';

export type { ItemAttributes } from './types';
export { holdsLines };

export type ItemProps = Omit<WebItemProps, 'onClick' | 'onPointerDown' | 'onPointerUp'> & {
	onClick?: () => void;
	onPointerDown?: () => void;
	onPointerUp?: () => void;
	testID?: string;
};

export { paintOf, toneOf } from './Item.frames';

const inlineInsets = { none: 4, sm: 8, md: 12, lg: 24 } as const;
const blockInsets = { none: 8, sm: 12, md: 16, lg: 20 } as const;

const skipRegistration = () => () => undefined;

const Item = (props: ItemProps) => {
	const {
		inset = 'none',
		insetBlock = 'none',
		align = 'center',
		selected,
		highlighted,
		focused,
		disabled,
		editing,
		variant,
		multiline,
		wrap,
		grabbable,
		dragging,
		children,
	} = props;
	const [wideReports, setWideReports] = useState(0);
	const [pressed, setPressed] = useState(false);

	const handlers = disabled ? {} : mapPressHandlers(props);
	const pressable = Object.keys(handlers).length > 0;

	const heldLines = multiline ?? holdsLines(children);
	const wide = heldLines || wideReports > 0;

	const reportLines = useCallback((lines: boolean) => {
		if (!lines) {
			return undefined;
		}
		setWideReports((count) => count + 1);
		return () => setWideReports((count) => count - 1);
	}, []);

	const contextValue = useMemo(
		() => ({
			descriptionIds: [],
			registerDescription: skipRegistration,
			registerTitle: skipRegistration,
			highlighted: !!highlighted,
			grabbable: !!grabbable,
			dragging: !!dragging,
			wide,
			reportLines: multiline === undefined && !heldLines ? reportLines : undefined,
		}),
		[highlighted, grabbable, dragging, wide, multiline, heldLines, reportLines],
	);

	const tone = toneOf({ editing, disabled, variant });
	const paint = paintOf({ editing, disabled, selected, focused: focused || pressed, reactsToPointer: false });

	let opacity = 1;
	if (disabled) {
		opacity = 0.5;
	} else if (dragging) {
		opacity = 0.4;
	}

	const frameStyle: ViewStyle = {
		flexDirection: 'row',
		alignItems: align === 'start' ? 'flex-start' : 'center',
		gap: wide ? 8 : 4,
		paddingHorizontal: inlineInsets[inset],
		paddingVertical: blockInsets[insetBlock],
	};

	const row = (
		<View style={frameStyle}>
			{children}
		</View>
	);

	return (
		<ItemContext.Provider value={contextValue}>
			{pressable ? (
				<Pressable
					{...handlers}
					onPressIn={() => setPressed(true)}
					onPressOut={() => setPressed(false)}
					accessibilityRole='button'
					accessibilityLabel={props['aria-label']}
					accessibilityState={{ selected: !!selected }}
					testID={props.testID}
					style={{ opacity: pressed ? 0.7 : opacity }}
				>
					{row}
				</Pressable>
			) : (
				<View pointerEvents='box-none' accessibilityLabel={props['aria-label']} testID={props.testID} style={{ opacity }}>
					{row}
				</View>
			)}
		</ItemContext.Provider>
	);
};

export default Item;
