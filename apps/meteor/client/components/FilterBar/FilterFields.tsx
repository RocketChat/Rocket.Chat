import { Box } from '@rocket.chat/fuselage';
import type { ReactNode, SubmitEvent } from 'react';
import { Children, isValidElement } from 'react';

export type FilterFieldsProps = {
	/** Each filter is a `Field` with a visible label. */
	children: ReactNode;
};

const preventSubmit = (event: SubmitEvent<HTMLFormElement>) => event.preventDefault();

/**
 * Filters that show a visible label, above a list or a dashboard: side by side in equal widths, wrapping when the row is too narrow.
 */
const FilterFields = ({ children }: FilterFieldsProps) => (
	<Box is='form' onSubmit={preventSubmit} marginBlock='x16' display='flex' flexWrap='wrap' gap='x8'>
		{Children.toArray(children).map((filter, index) => (
			<Box key={isValidElement(filter) ? filter.key : index} flexGrow={1} flexShrink={1} flexBasis='12rem'>
				{filter}
			</Box>
		))}
	</Box>
);

export default FilterFields;
