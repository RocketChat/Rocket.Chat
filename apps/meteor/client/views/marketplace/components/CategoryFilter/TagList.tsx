import { Chip } from '@rocket.chat/fuselage';

import { AppliedFilters } from '../../../../components/FilterBar';
import type { CategoryDropdownItem, CategoryDropDownListProps } from '../../definitions/CategoryDropdownDefinitions';

export type TagListProps = {
	categories: (CategoryDropdownItem & { checked: true })[];
	onClick: CategoryDropDownListProps['onSelected'];
};

const TagList = ({ categories, onClick }: TagListProps) => {
	return (
		<AppliedFilters>
			{categories.map((category) => (
				<Chip key={category.id} onClick={() => onClick(category)}>
					{category.label}
				</Chip>
			))}
		</AppliedFilters>
	);
};

export default TagList;
