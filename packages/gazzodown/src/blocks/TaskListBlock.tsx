import { CheckBox, MarkupList, MarkupListItem } from '@rocket.chat/fuselage';
import type * as MessageParser from '@rocket.chat/message-parser';
import { useContext } from 'react';

import InlineElements from '../elements/InlineElements';
import { MarkupInteractionContext } from '../MarkupInteractionContext';
import NestedListsBlock, { NestedListContext } from './NestedListsBlock';

export type TaskListBlockProps = {
	tasks: MessageParser.Task[];
};

const TaskListBlock = ({ tasks }: TaskListBlockProps) => {
	const { onTaskChecked } = useContext(MarkupInteractionContext);
	const nested = useContext(NestedListContext);

	return (
		<MarkupList kind='tasks' nested={nested}>
			{tasks.map((item, index) => (
				<MarkupListItem key={index}>
					<CheckBox checked={item.status} onChange={onTaskChecked?.(item)} /> <InlineElements>{item.value}</InlineElements>
					{item.nested && <NestedListsBlock lists={item.nested} />}
				</MarkupListItem>
			))}
		</MarkupList>
	);
};

export default TaskListBlock;
