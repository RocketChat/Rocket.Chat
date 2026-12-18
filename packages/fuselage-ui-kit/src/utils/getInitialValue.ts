import { toCanonicalElementType } from '@rocket.chat/ui-kit';
import type * as UiKit from '@rocket.chat/ui-kit';

export type Value = { value: unknown; blockId?: string };

const hasInitialValue = (element: UiKit.ActionableElement): element is UiKit.ActionableElement & { initialValue: number | string } =>
	'initialValue' in element;

const hasSnakeCaseInitialValue = (element: UiKit.ActionableElement): element is UiKit.ActionableElement & { initial_value: string } =>
	'initial_value' in element;

const hasInitialTime = (element: UiKit.ActionableElement): element is UiKit.ActionableElement & { initialTime: string } =>
	'initialTime' in element;

const hasInitialDate = (element: UiKit.ActionableElement): element is UiKit.ActionableElement & { initialDate: string } =>
	'initialDate' in element;

const hasInitialDateTime = (element: UiKit.ActionableElement): element is UiKit.ActionableElement & { initial_date_time: number } =>
	'initial_date_time' in element;

const hasInitialOption = (element: UiKit.ActionableElement): element is UiKit.ActionableElement & { initialOption: UiKit.Option } =>
	'initialOption' in element;

const hasInitialOptions = (element: UiKit.ActionableElement): element is UiKit.ActionableElement & { initialOptions: UiKit.Option[] } =>
	'initialOptions' in element;

const hasSnakeCaseInitialOption = (
	element: UiKit.ActionableElement,
): element is UiKit.ActionableElement & { initial_option: UiKit.Option } => 'initial_option' in element;

const hasSnakeCaseInitialOptions = (
	element: UiKit.ActionableElement,
): element is UiKit.ActionableElement & { initial_options: UiKit.Option[] } => 'initial_options' in element;

const initialSelectionFields = [
	'initial_user',
	'initial_users',
	'initial_channel',
	'initial_channels',
	'initial_conversation',
	'initial_conversations',
] as const;

const getInitialSelection = (element: UiKit.ActionableElement) => {
	const field = initialSelectionFields.find((field) => field in element);
	return field ? (element as unknown as Record<typeof field, string | string[] | undefined>)[field] : undefined;
};

// These groups report the option the user toggled, so their value is always a list: toggling adds to it instead of replacing it.
const isOptionGroup = (element: UiKit.ActionableElement) => {
	const type = toCanonicalElementType(element.type);
	return type === 'checkbox' || type === 'toggle_switch';
};

export const getInitialValue = (element: UiKit.ActionableElement) =>
	// Numbers are checked first so a timestamp or a linear-scale point of 0 is kept rather than falling through the chain below.
	(hasInitialDateTime(element) && typeof element.initial_date_time === 'number' ? element.initial_date_time : undefined) ??
	(hasInitialValue(element) && typeof element.initialValue === 'number' ? element.initialValue : undefined) ??
	((hasInitialValue(element) && element.initialValue) ||
		(hasSnakeCaseInitialValue(element) && element.initial_value) ||
		(hasInitialTime(element) && element.initialTime) ||
		(hasInitialDate(element) && element.initialDate) ||
		(hasInitialOption(element) && element.initialOption.value) ||
		(hasInitialOptions(element) && element.initialOptions.map((option) => option.value)) ||
		(hasSnakeCaseInitialOption(element) && element.initial_option?.value) ||
		(hasSnakeCaseInitialOptions(element) && element.initial_options?.map((option) => option.value)) ||
		getInitialSelection(element) ||
		(isOptionGroup(element) ? [] : undefined));
