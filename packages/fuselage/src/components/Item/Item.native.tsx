import { useCallback, useMemo, useState } from 'react';

import { mapPressHandlers } from '../../helpers/mapPressHandlers';
import { Pressable, styled, View } from '../../primitives';
import { holdsLines } from './holdsLines';
import type { ItemProps as WebItemProps } from './Item';
import { ItemContext } from './ItemContext';

export type { ItemAttributes } from './types';
export { holdsLines };

export type ItemProps = Omit<WebItemProps, 'onClick' | 'onPointerDown' | 'onPointerUp'> & {
	onClick?: () => void;
	onPointerDown?: () => void;
	onPointerUp?: () => void;
	testID?: string;
};

const ItemRowFrame = styled(View, {
	flexDirection: 'row',
	variants: {
		align: { start: { alignItems: 'flex-start' }, center: { alignItems: 'center' } },
		wrap: { true: { flexWrap: 'wrap' } },
		wide: { true: { gap: 8 }, false: { gap: 4 } },
		inset: {
			none: { paddingHorizontal: 4 },
			sm: { paddingHorizontal: 8 },
			md: { paddingHorizontal: 12 },
			lg: { paddingHorizontal: 24 },
		},
		insetBlock: {
			none: { paddingVertical: 8 },
			sm: { paddingVertical: 12 },
			md: { paddingVertical: 16 },
			lg: { paddingVertical: 20 },
		},
	},
});

const skipRegistration = () => () => undefined;

const Item = (props: ItemProps) => {
	const {
		inset = 'none',
		insetBlock = 'none',
		align = 'center',
		selected,
		highlighted,
		disabled,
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

	let opacity = 1;
	if (disabled) {
		opacity = 0.5;
	} else if (dragging) {
		opacity = 0.4;
	}

	const row = (
		<ItemRowFrame align={align === 'start' ? 'start' : 'center'} wrap={!!wrap} wide={wide} inset={inset} insetBlock={insetBlock}>
			{children}
		</ItemRowFrame>
	);

	return (
		<ItemContext.Provider value={contextValue}>
			{pressable ? (
				<Pressable
					press={{
						'role': 'button',
						'aria-label': props['aria-label'],
						'aria-selected': !!selected,
						'testID': props.testID,
						'onPress': handlers.onPress,
						'onLongPress': handlers.onLongPress,
						'onPointerDown': () => setPressed(true),
						'onPointerUp': () => setPressed(false),
					}}
					frame
				>
					<View opacity={pressed ? 0.7 : opacity}>{row}</View>
				</Pressable>
			) : (
				<View pointerEvents='box-none' aria-label={props['aria-label']} testID={props.testID} opacity={opacity}>
					{row}
				</View>
			)}
		</ItemContext.Provider>
	);
};

export default Item;
