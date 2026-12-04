import type { AllHTMLAttributes, ElementType, RefAttributes } from 'react';

export type ItemDragHandleProps = {
	is?: ElementType;
	disabled?: boolean;
} & Omit<AllHTMLAttributes<HTMLElement>, 'is' | 'disabled'> &
	RefAttributes<HTMLElement>;

// Drag handles are a pointer-only affordance with no native equivalent.
const ItemDragHandle = (_props: ItemDragHandleProps) => null;

export default ItemDragHandle;
