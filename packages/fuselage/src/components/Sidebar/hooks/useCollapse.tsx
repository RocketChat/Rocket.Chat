import { useToggle } from '@rocket.chat/fuselage-hooks';
import { useId, type KeyboardEventHandler, type MouseEvent } from 'react';

// Every key a bar can get, so a part that forwards them by name reads one shape
type CollapseBarProps = {
	'aria-controls'?: string;
	'aria-expanded': 'true' | 'false';
	'aria-disabled'?: 'true';
	'aria-labelledby'?: string;
	'tabIndex'?: number;
	'onClick'?: (event: MouseEvent<HTMLElement>) => void;
	'onKeyDown'?: KeyboardEventHandler;
};

const hasPropExpanded = (expanded: boolean | undefined) => expanded !== undefined;

export const useCollapse = ({
	expanded: propExpanded,
	defaultExpanded,
	disabled,
	noncollapsible,
	tabIndex = 0,
	onToggle,
}: {
	expanded?: boolean;
	defaultExpanded?: boolean;
	disabled?: boolean;
	noncollapsible?: boolean;
	tabIndex?: number;
	onToggle?: (expanded: boolean) => void;
}) => {
	const [stateExpanded, toggleStateExpanded] = useToggle(defaultExpanded);
	const controlled = hasPropExpanded(propExpanded);
	const expanded = controlled ? propExpanded : stateExpanded;

	const panelExpanded = noncollapsible || expanded;

	const titleId = useId();
	const panelId = useId();

	const toggle = () => {
		if (!controlled) {
			toggleStateExpanded();
		}
		onToggle?.(!expanded);
	};

	const handleClick = (e: MouseEvent<HTMLElement>) => {
		if (disabled) {
			return;
		}
		e.currentTarget?.blur();
		toggle();
	};

	const handleKeyDown: KeyboardEventHandler = (event) => {
		if (disabled || event.currentTarget !== event.target) {
			return;
		}

		if (['Enter', 'Space'].includes(event.code)) {
			event.preventDefault();

			if (event.repeat) {
				return;
			}

			toggle();
		}
	};

	const collapsibleProps = {
		'aria-controls': panelId,
		'aria-expanded': expanded ? 'true' : 'false',
		'tabIndex': !disabled ? tabIndex : undefined,
		'onClick': handleClick,
		'onKeyDown': handleKeyDown,
	} as const;

	const nonCollapsibleProps = {
		'aria-disabled': 'true',
		'aria-expanded': 'true',
		'aria-labelledby': titleId,
		tabIndex,
	} as const;

	const barProps: CollapseBarProps = noncollapsible ? nonCollapsibleProps : collapsibleProps;

	return { barProps, titleId, panelId, panelExpanded, expanded };
};
