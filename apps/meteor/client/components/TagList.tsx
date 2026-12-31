import { Stack, Tag } from '@rocket.chat/fuselage';
import type { ComponentProps } from 'react';

export type TagListProps = {
	'tags': string[];
	'variant'?: ComponentProps<typeof Tag>['variant'];
	'aria-labelledby'?: string;
};

/**
 * Tags in a row that wraps onto more lines, read as one list.
 */
const TagList = ({ tags, variant, 'aria-labelledby': labelledBy }: TagListProps) => (
	<Stack is='ul' direction='row' wrap gap='x4' aria-labelledby={labelledBy}>
		{tags.map((tag, index) => (
			<li key={`${tag}-${index}`}>
				<Tag variant={variant}>{tag}</Tag>
			</li>
		))}
	</Stack>
);

export default TagList;
