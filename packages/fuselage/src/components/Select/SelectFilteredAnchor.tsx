import { useContext, type InputEvent } from 'react';

import type { SelectAnchorParams } from './SelectAnchorParams.js';
import SelectFilter from './SelectFilter.js';
import { SelectFilteredContext } from './SelectFilteredContext.js';

type SelectFilteredAnchorProps = SelectAnchorParams;

function SelectFilteredAnchor({ children: _children, ...props }: SelectFilteredAnchorProps) {
	const { placeholder, filter, setFilter } = useContext(SelectFilteredContext);

	return (
		<SelectFilter
			placeholder={placeholder}
			value={filter}
			onInput={(e: InputEvent<HTMLInputElement>) => setFilter?.(e.currentTarget.value)}
			{...props}
		/>
	);
}

export default SelectFilteredAnchor;
