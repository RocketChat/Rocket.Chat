import type { IRoom, ISecurityLabel } from '@rocket.chat/core-typings';
import { create } from 'zustand';

/**
 * The label each sender picked in the composer of a room, kept for the next messages until they pick another or go
 * back to the room's default. Rooms without a pick use the default the server decides.
 */
export const useSecurityLabelChoices = create<Record<IRoom['_id'], ISecurityLabel>>(() => ({}));

export const chooseSecurityLabel = (rid: IRoom['_id'], label: ISecurityLabel | undefined): void =>
	useSecurityLabelChoices.setState((choices) => {
		const { [rid]: _previous, ...others } = choices;
		return label ? { ...others, [rid]: label } : others;
	}, true);

export const getChosenSecurityLabel = (rid: IRoom['_id']): ISecurityLabel | undefined => useSecurityLabelChoices.getState()[rid];
