import { Stack, Tag } from '@rocket.chat/fuselage';

export type TagListProps = {
	'tags': string[];
	/** Shows the tags as read-only, as in a table row. */
	'disabled'?: boolean;
	'aria-labelledby'?: string;
};

/**
 * Tags in a row that wraps onto more lines, read as one list.
 */
const TagList = ({ tags, disabled, 'aria-labelledby': labelledBy }: TagListProps) => (
	<Stack is='ul' direction='row' wrap gap='x4' aria-labelledby={labelledBy}>
		{tags.map((tag, index) => (
			<li key={`${tag}-${index}`}>
				<Tag disabled={disabled}>{tag}</Tag>
			</li>
		))}
	</Stack>
);

export default TagList;
