import { Children, createContext, Fragment, isValidElement } from 'react';
import type { ReactNode } from 'react';

export type SegmentPosition = 'only' | 'first' | 'middle' | 'last';

export type SegmentTone = 'default' | 'danger' | 'warning' | 'success' | 'primary';

export type Segment = {
	position: SegmentPosition;
	tone: SegmentTone;
	/** The segment shows the group's background through it, as the trigger of a `SplitButton` does. */
	ghost: boolean;
};

/** What a `SplitButton` tells the buttons it holds: where they sit in the group, and the group's tone. */
export const SegmentContext = createContext<Segment | undefined>(undefined);

const known = new Map<string, Segment>();

/** One value per position, tone and kind, so the buttons that read it do not re-render when their group does. */
export const segmentValue = (position: SegmentPosition, tone: SegmentTone, ghost: boolean): Segment => {
	const key = `${position}|${tone}|${ghost}`;
	let segment = known.get(key);
	if (!segment) {
		segment = { position, tone, ghost };
		known.set(key, segment);
	}
	return segment;
};

/** Where the control at `index` sits among the `count` controls of a group. */
export const positionOf = (index: number, count: number): SegmentPosition => {
	if (count === 1) return 'only';
	if (index === 0) return 'first';
	return index === count - 1 ? 'last' : 'middle';
};

type GroupMember = { key: string; node: ReactNode };

/** The controls of the group in order, with the controls of a fragment in its place, each under a key unique in the group. */
export const segmentsOf = (children: ReactNode, prefix = ''): GroupMember[] =>
	Children.toArray(children).flatMap((child, index) => {
		const key = `${prefix}${isValidElement(child) ? child.key : index}`;
		if (isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment) {
			return segmentsOf(child.props.children, `${key}/`);
		}
		return [{ key, node: child }];
	});
