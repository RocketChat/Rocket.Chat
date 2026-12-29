import { useStableCallback, useSafely } from '@rocket.chat/fuselage-hooks';
import * as UiKit from '@rocket.chat/ui-kit';
import type { KeyboardEvent } from 'react';
import { useContext, useEffect, useMemo, useRef, useState } from 'react';

import { UiKitContext } from '../contexts/UiKitContext.js';
import { askConfirmation } from '../utils/askConfirmation.js';
import { getInitialValue } from '../utils/getInitialValue.js';
import { useStringFromTextObject } from './useStringFromTextObject.js';

const getElementValueFromState = (
	actionId: string,
	values: Record<
		string,
		| {
				value: unknown;
		  }
		| undefined
	>,
	initialValue: string | number | string[] | undefined,
) => (values && (values[actionId]?.value as string | number | string[] | undefined)) ?? initialValue;

// A checkbox reports the option it toggled, but the field's value is the whole selection.
type ElementValue = string | number | string[] | undefined;

const nextValue = (current: ElementValue, changed: ElementValue): ElementValue => {
	if (!Array.isArray(current) || Array.isArray(changed) || changed === undefined) {
		return changed;
	}

	const option = String(changed);
	return current.includes(option) ? current.filter((item) => item !== option) : [...current, option];
};

type UiKitState<TElement extends UiKit.ActionableElement = UiKit.ActionableElement> = {
	loading: boolean;
	setLoading: (loading: boolean) => void;
	error?: string;
	value: UiKit.ActionOf<TElement>;
	onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void;
};

export const useUiKitState = <TElement extends UiKit.ActionableElement>(
	element: TElement,
	context: UiKit.BlockContext,
): [
	state: UiKitState<TElement>,
	action: (
		pseudoEvent?:
			| Event
			| { target: EventTarget; onConfirmed?: () => void }
			| { target: { value: UiKit.ActionOf<TElement> }; onConfirmed?: () => void },
	) => Promise<void>,
] => {
	const { blockId, actionId, appId, dispatchActionConfig, confirm } = element;
	const fromTextObjectToString = useStringFromTextObject();
	const { action, appId: appIdFromContext = undefined, viewId = undefined, updateState } = useContext(UiKitContext);

	const initialValue = getInitialValue(element);

	const { values, errors } = useContext(UiKitContext);

	const _value = getElementValueFromState(actionId, values, initialValue);
	const error = Array.isArray(errors)
		? errors.find((error) => Object.keys(error).find((key) => key === actionId))?.[actionId]
		: errors?.[actionId];

	const [value, setValue] = useSafely(useState(_value));
	const [loading, setLoading] = useSafely(useState(false));

	const actionFunction = useStableCallback(async (e: any) => {
		// FIXME: fix typings
		const {
			target: { value: elValue },
		} = e;

		setLoading(true);

		const next = nextValue(value, elValue);
		setValue(next);

		await updateState?.({ blockId, appId, actionId, value: next, viewId }, e);
		await action(
			{
				blockId,
				appId: appId || appIdFromContext || 'core',
				actionId,
				value: elValue,
				viewId,
			},
			e,
		);
		setLoading(false);
	});

	// Used for triggering actions on text inputs. Removing the load state
	// makes the text input field remain focused after running the action
	const noLoadStateActionFunction = useStableCallback(async (e: any) => {
		// FIXME: fix typings
		const {
			target: { value },
		} = e;
		setValue(value);

		if (updateState) {
			await updateState({ blockId, appId, actionId, value, viewId }, e);
		}

		await action(
			{
				blockId,
				appId: appId || appIdFromContext || 'core',
				actionId,
				value,
				viewId,
				dispatchActionConfig,
			},
			e,
		);
	});

	const stateFunction = useStableCallback(async (e: any) => {
		// FIXME: fix typings
		const {
			target: { value: elValue },
		} = e;

		// This path never asks, so the value counts as accepted.
		(e as { onConfirmed?: () => void } | undefined)?.onConfirmed?.();
		const next = nextValue(value, elValue);
		setValue(next);

		await updateState?.(
			{
				blockId,
				appId: appId || appIdFromContext || 'core',
				actionId,
				value: next,
				viewId,
			},
			e,
		);
	});

	const identity = JSON.stringify([actionId, blockId, viewId]);
	const identityRef = useRef<string | undefined>(identity);
	useEffect(() => {
		identityRef.current = identity;
		return () => {
			identityRef.current = undefined;
		};
	}, [identity]);

	const isAccepted = async () => {
		if (!confirm) {
			return true;
		}
		const asked = identityRef.current;
		const accepted = await askConfirmation({
			title: fromTextObjectToString(confirm.title) ?? '',
			text: fromTextObjectToString(confirm.text) ?? '',
			confirm: fromTextObjectToString(confirm.confirm) ?? '',
			deny: fromTextObjectToString(confirm.deny) ?? '',
			style: confirm.style,
		});
		return accepted && identityRef.current === asked;
	};

	const confirmedAction = useStableCallback(async (e: any) => {
		if (await isAccepted()) {
			(e as { onConfirmed?: () => void } | undefined)?.onConfirmed?.();
			await actionFunction(e);
		}
	});

	const sendsOnEnter = Array.isArray(dispatchActionConfig) && dispatchActionConfig.includes('on_enter_pressed');

	const onEnterKeyDown = useStableCallback(async (event: KeyboardEvent<HTMLElement>) => {
		if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) {
			return;
		}

		event.preventDefault();
		if (!(await isAccepted())) {
			return;
		}
		await action(
			{
				blockId,
				appId: appId || appIdFromContext || 'core',
				actionId,
				value,
				viewId,
				dispatchActionConfig,
			},
			event as unknown as Parameters<typeof action>[1],
		);
	});

	const result: UiKitState = useMemo(
		() => ({ loading, setLoading, error, value, onKeyDown: sendsOnEnter ? onEnterKeyDown : undefined }),
		[loading, setLoading, error, value, sendsOnEnter, onEnterKeyDown],
	);

	if (
		element.type === 'plain_text_input' &&
		Array.isArray(element?.dispatchActionConfig) &&
		element.dispatchActionConfig.includes('on_character_entered')
	) {
		return [result, noLoadStateActionFunction];
	}

	if (context === UiKit.BlockContext.SECTION || context === UiKit.BlockContext.ACTION) {
		return [result, confirmedAction];
	}

	if (Array.isArray(element?.dispatchActionConfig) && element.dispatchActionConfig.includes('on_item_selected')) {
		return [result, confirmedAction];
	}

	return [result, stateFunction];
};
