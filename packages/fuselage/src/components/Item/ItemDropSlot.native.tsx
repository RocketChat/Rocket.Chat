import type { AllHTMLAttributes, ElementType, RefAttributes } from 'react';

export type ItemDropSlotProps = {
	is?: ElementType;
	dropTarget?: 'available' | 'active';
} & Omit<AllHTMLAttributes<HTMLElement>, 'is'> &
	RefAttributes<HTMLElement>;

// Drop slots are a drag-and-drop affordance with no native equivalent.
const ItemDropSlot = (_props: ItemDropSlotProps) => null;

export default ItemDropSlot;
