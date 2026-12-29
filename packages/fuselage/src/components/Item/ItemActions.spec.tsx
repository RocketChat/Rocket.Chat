import { act, render } from '@testing-library/react';
import { useContext } from 'react';

import Item from './Item.js';
import ItemActions from './ItemActions.js';
import { ItemActionsContext } from './ItemContext.js';

describe('ItemActions', () => {
	it('stays shown while any of the menus it holds is open', () => {
		let holdOpen: (() => () => void) | undefined;
		const Holder = () => {
			holdOpen = useContext(ItemActionsContext);
			return null;
		};
		const { container } = render(
			<Item>
				<ItemActions reveal='hover'>
					<Holder />
				</ItemActions>
			</Item>,
		);
		const actions = container.querySelector('.rcx-item__actions');
		const hidden = actions?.className;

		let releaseFirst = () => undefined as void;
		let releaseSecond = () => undefined as void;
		act(() => {
			releaseFirst = holdOpen!();
			releaseSecond = holdOpen!();
		});
		const shown = actions?.className;
		expect(shown).not.toBe(hidden);

		act(() => releaseFirst());
		expect(actions?.className).toBe(shown);

		act(() => releaseSecond());
		expect(actions?.className).toBe(hidden);
	});
});
