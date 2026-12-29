import { Box, PopoverSurface } from '@rocket.chat/fuselage';
import { useMergedRefs, usePosition, usePreventScrollOutside } from '@rocket.chat/fuselage-hooks';
import type { ReactNode, Ref, RefObject } from 'react';
import { useMemo, useRef, forwardRef } from 'react';

const getDropdownContainer = (descendant: HTMLElement | null) => {
	for (let element = descendant ?? document.body; element !== document.body; element = element.parentElement ?? document.body) {
		if (
			getComputedStyle(element).transform !== 'none' ||
			getComputedStyle(element).position === 'fixed' ||
			getComputedStyle(element).willChange === 'transform'
		) {
			return element;
		}
	}

	return document.body;
};

const PICKER_HEIGHT = 480;
const PICKER_GAP = 12;
const SURFACE_PADDING_BLOCK = 24;

const useDropdownPosition = (reference: RefObject<HTMLElement | null>, target: RefObject<HTMLElement | null>) => {
	const innerContainer = getDropdownContainer(reference.current);
	const viewHeight = document.body.getBoundingClientRect().height;
	const refRect = reference.current?.getBoundingClientRect();
	const refTop = refRect?.top ?? 0;
	const refBottom = refRect?.bottom ?? 0;
	const targetHeight = target.current?.getBoundingClientRect().height || 0;

	const placement = useMemo(() => {
		if (refTop >= viewHeight / 2) {
			return 'top-start';
		}
		return 'bottom-end';
		// oxlint-disable-next-line react-hooks/exhaustive-deps
	}, [targetHeight, refTop]);

	const availableHeight = placement === 'top-start' ? refTop - PICKER_GAP : viewHeight - refBottom - PICKER_GAP;
	const contentHeight = Math.max(Math.min(PICKER_HEIGHT, availableHeight) - SURFACE_PADDING_BLOCK, 0);

	const { style } = usePosition(reference as RefObject<HTMLElement>, target as RefObject<HTMLElement>, {
		placement,
		container: innerContainer,
	});

	return { style, contentHeight };
};

export type EmojiPickerDesktopDropdownProps = {
	children: ReactNode;
	reference: RefObject<HTMLElement | null>;
};

/**
 * @reference is the trigger element target
 * @ref is the dropdown element target
 *  */
const EmojiPickerDesktopDropdown = forwardRef(function ToolboxDropdownDesktop(
	{ reference, children }: EmojiPickerDesktopDropdownProps,
	ref: Ref<HTMLElement>,
) {
	const targetRef = useRef<HTMLElement>(null);
	const mergedRef = useMergedRefs(ref, targetRef);

	const { style, contentHeight } = useDropdownPosition(reference, targetRef);
	// The picker belongs to the message it was opened from, and scrolling the page would leave it beside another one.
	usePreventScrollOutside(targetRef);

	return (
		<PopoverSurface style={style} ref={mergedRef}>
			<Box display='flex' flexDirection='column' height={contentHeight}>
				{children}
			</Box>
		</PopoverSurface>
	);
});

export default EmojiPickerDesktopDropdown;
