import { useSafely } from '@rocket.chat/fuselage-hooks';
import { extractInitialStateFromLayout } from '@rocket.chat/fuselage-ui-kit';
import type * as UiKit from '@rocket.chat/ui-kit';
import type { Dispatch } from 'react';
import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';

import { useUiKitActionManager } from './useUiKitActionManager';

type Values = { [actionId: string]: { value: unknown; blockId?: string } };

type ValuesAction =
	| { type: 'update'; actionId: string; payload: { value: unknown; blockId?: string } }
	| { type: 'reseed'; blocks: UiKit.LayoutBlock[] };

// When the app replaces the blocks, an element that stays keeps what the user entered.
const reseedValues = (values: Values, blocks: UiKit.LayoutBlock[]): Values =>
	Object.fromEntries(
		Object.entries(extractInitialStateFromLayout(blocks)).map(([actionId, seeded]) => {
			const current = values[actionId];
			return [actionId, current ? { value: current.value, blockId: seeded.blockId ?? current.blockId } : seeded];
		}),
	);

const reduceValues = (values: Values, action: ValuesAction): Values => {
	switch (action.type) {
		case 'update':
			return { ...values, [action.actionId]: action.payload };

		case 'reseed':
			return reseedValues(values, action.blocks);
	}
};

type ViewErrors = { [field: string]: string }[] | { [field: string]: string };

// A field's error describes the value the app rejected, so it no longer applies once the user changes that value.
export const withoutFieldError = (errors: ViewErrors | undefined, actionId: string): ViewErrors | undefined => {
	if (Array.isArray(errors)) {
		return errors.map(({ [actionId]: _, ...rest }) => rest).filter((error) => Object.keys(error).length > 0);
	}

	if (errors && actionId in errors) {
		const { [actionId]: _, ...rest } = errors;
		return rest;
	}

	return errors;
};

const getViewId = (view: UiKit.View): string => {
	if ('id' in view && typeof view.id === 'string') {
		return view.id;
	}

	if ('viewId' in view && typeof view.viewId === 'string') {
		return view.viewId;
	}

	throw new Error('Invalid view');
};

const getViewFromInteraction = (interaction: UiKit.ServerInteraction): UiKit.View | undefined => {
	if ('view' in interaction && typeof interaction.view === 'object') {
		return interaction.view;
	}

	if (interaction.type === 'banner.open') {
		return interaction;
	}

	return undefined;
};

type UseUiKitViewReturnType<TView extends UiKit.View> = {
	view: TView;
	/** The errors the fields show: what the app sent, minus the fields the user changed since. */
	errors?: { [field: string]: string }[];
	/** The errors as the app sent them. It changes only when the app answers, so focus can follow it without moving while the user types. */
	receivedErrors?: { [field: string]: string }[];
	/** Drops the errors of the previous submit, whose values the app is about to judge again. */
	clearErrors: () => void;
	values: { [actionId: string]: { value: unknown; blockId?: string } };
	updateValues: Dispatch<{ actionId: string; payload: { value: unknown; blockId?: string } }>;
	state: {
		[blockId: string]: {
			[key: string]: unknown;
		};
	};
};

export function useUiKitView<S extends UiKit.View>(initialView: S): UseUiKitViewReturnType<S> {
	const [errors, setErrors] = useSafely(useState<{ [field: string]: string }[] | undefined>());
	const [receivedErrors, setReceivedErrors] = useSafely(useState<{ [field: string]: string }[] | undefined>());
	const [values, dispatchValues] = useSafely(useReducer(reduceValues, initialView.blocks, extractInitialStateFromLayout));
	const updateValues = useCallback<UseUiKitViewReturnType<S>['updateValues']>(
		({ actionId, payload }) => {
			dispatchValues({ type: 'update', actionId, payload });
			setErrors((errors) => withoutFieldError(errors, actionId) as typeof errors);
		},
		[dispatchValues, setErrors],
	);
	const clearErrors = useCallback(() => setErrors(undefined), [setErrors]);
	const [view, updateView] = useSafely(useState(initialView));
	const actionManager = useUiKitActionManager();

	const state = useMemo(() => {
		return Object.entries(values).reduce<{ [blockId: string]: { [actionId: string]: unknown } }>((obj, [key, payload]) => {
			if (!payload?.blockId) {
				return obj;
			}

			const { blockId, value } = payload;
			obj[blockId] = obj[blockId] || {};
			obj[blockId][key] = value;

			return obj;
		}, {});
	}, [values]);

	const viewId = getViewId(view);

	useEffect(() => {
		const handleUpdate = (interaction: UiKit.ServerInteraction): void => {
			if (interaction.type === 'errors') {
				setErrors(interaction.errors);
				setReceivedErrors(interaction.errors);
				return;
			}

			const update = getViewFromInteraction(interaction);
			updateView((view) => ({ ...view, ...update }));

			if (update?.blocks) {
				dispatchValues({ type: 'reseed', blocks: update.blocks });
			}
		};

		actionManager.on(viewId, handleUpdate);

		return (): void => {
			actionManager.off(viewId, handleUpdate);
		};
	}, [actionManager, setErrors, setReceivedErrors, updateView, dispatchValues, viewId]);

	return { view, errors, receivedErrors, clearErrors, values, updateValues, state };
}
