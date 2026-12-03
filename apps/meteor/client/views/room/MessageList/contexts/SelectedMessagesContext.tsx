import type { SyntheticEvent } from 'react';
import { createContext, useCallback, useContext, useEffect, useSyncExternalStore } from 'react';

import { selectedMessageStore } from '../../providers/SelectedMessageStore';

export const SelectedMessageContext = createContext({
	selectedMessageStore,
});

export const useIsSelectedMessage = (mid: string, omit?: boolean): boolean => {
	const { selectedMessageStore } = useContext(SelectedMessageContext);

	const subscribe = useCallback(
		(callback: () => void): (() => void) => selectedMessageStore.on(mid, callback),
		[selectedMessageStore, mid],
	);

	const getSnapshot = (): boolean => selectedMessageStore.isSelected(mid);

	const isSelected = useSyncExternalStore(subscribe, getSnapshot);

	useEffect(() => {
		if (isSelected || omit) {
			return;
		}

		selectedMessageStore.addAvailableMessage(mid);

		return () => selectedMessageStore.removeAvailableMessage(mid);
	}, [mid, selectedMessageStore, isSelected, omit]);

	return isSelected;
};

export const useIsSelecting = (): boolean => {
	const { selectedMessageStore } = useContext(SelectedMessageContext);

	const subscribe = useCallback(
		(callback: () => void): (() => void) => selectedMessageStore.on('toggleIsSelecting', callback),
		[selectedMessageStore],
	);

	const getSnapshot = (): boolean => selectedMessageStore.getIsSelecting();

	return useSyncExternalStore(subscribe, getSnapshot);
};

export const useToggleSelect = (mid: string): ((event?: SyntheticEvent<HTMLElement>) => void) => {
	const { selectedMessageStore } = useContext(SelectedMessageContext);

	return useCallback(
		(event) => {
			event?.stopPropagation();
			selectedMessageStore.toggle(mid);
		},
		[mid, selectedMessageStore],
	);
};

export const useToggleSelectAll = (): (() => void) => {
	const { selectedMessageStore } = useContext(SelectedMessageContext);
	return useCallback(() => {
		selectedMessageStore.toggleAll(Array.from(selectedMessageStore.availableMessages));
	}, [selectedMessageStore]);
};

export const useClearSelection = (): (() => void) => {
	const { selectedMessageStore } = useContext(SelectedMessageContext);
	return useCallback(() => {
		selectedMessageStore.clearStore();
	}, [selectedMessageStore]);
};

export const useCountSelected = (): number => {
	const { selectedMessageStore } = useContext(SelectedMessageContext);

	const subscribe = useCallback(
		(callback: () => void): (() => void) => selectedMessageStore.on('change', callback),
		[selectedMessageStore],
	);

	const getSnapshot = (): number => selectedMessageStore.count();

	return useSyncExternalStore(subscribe, getSnapshot);
};

export const useAvailableMessagesCount = () => {
	const { selectedMessageStore } = useContext(SelectedMessageContext);

	const subscribe = useCallback(
		(callback: () => void): (() => void) => selectedMessageStore.on('change', callback),
		[selectedMessageStore],
	);

	const getSnapshot = () => selectedMessageStore.availableMessagesCount();

	return useSyncExternalStore(subscribe, getSnapshot);
};

export const useIsSelectedMessages = (mids: string[]): boolean => {
	const { selectedMessageStore } = useContext(SelectedMessageContext);
	const key = mids.join(',');

	const subscribe = useCallback(
		(callback: () => void): (() => void) => {
			const unsubscribers = key.split(',').map((mid) => selectedMessageStore.on(mid, callback));
			return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
		},
		[selectedMessageStore, key],
	);

	const getSnapshot = (): boolean => key.split(',').every((mid) => selectedMessageStore.isSelected(mid));

	const isSelected = useSyncExternalStore(subscribe, getSnapshot);

	useEffect(() => {
		const unselected = key.split(',').filter((mid) => !selectedMessageStore.isSelected(mid));

		unselected.forEach((mid) => selectedMessageStore.addAvailableMessage(mid));

		return () => unselected.forEach((mid) => selectedMessageStore.removeAvailableMessage(mid));
	}, [key, selectedMessageStore, isSelected]);

	return isSelected;
};

/** Selects every message of a set, or clears them all when every one is already selected. */
export const useToggleSelectMessages = (mids: string[]): ((event?: SyntheticEvent<HTMLElement>) => void) => {
	const { selectedMessageStore } = useContext(SelectedMessageContext);
	const key = mids.join(',');

	return useCallback(
		(event) => {
			event?.stopPropagation();
			const ids = key.split(',');
			const allSelected = ids.every((mid) => selectedMessageStore.isSelected(mid));
			ids.filter((mid) => allSelected || !selectedMessageStore.isSelected(mid)).forEach((mid) => selectedMessageStore.toggle(mid));
		},
		[key, selectedMessageStore],
	);
};
