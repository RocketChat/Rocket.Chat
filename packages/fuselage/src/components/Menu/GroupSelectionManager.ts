import type { MultipleSelectionState } from '@react-stately/selection';
import { SelectionManager } from '@react-stately/selection';
import type { FocusStrategy, Key } from '@react-types/shared';

/**
 * The selection of one section of a menu, kept apart from the menu's, while the focus stays the menu's so the arrow keys
 * still move across every section.
 *
 * Taken from react-aria-components' `MenuSection`:
 * https://github.com/adobe/react-spectrum/blob/main/packages/react-aria-components/src/Menu.tsx
 */
export class GroupSelectionManager extends SelectionManager {
	private parent: SelectionManager;

	constructor(parent: SelectionManager, state: MultipleSelectionState) {
		super(parent.collection, state);
		this.parent = parent;
	}

	override get focusedKey() {
		return this.parent.focusedKey;
	}

	override get isFocused() {
		return this.parent.isFocused;
	}

	override setFocusedKey(key: Key | null, childFocusStrategy?: FocusStrategy): void {
		return this.parent.setFocusedKey(key, childFocusStrategy);
	}

	override setFocused(isFocused: boolean): void {
		this.parent.setFocused(isFocused);
	}

	override get childFocusStrategy() {
		return this.parent.childFocusStrategy;
	}
}
