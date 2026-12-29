import { cx, cxx } from '../../helpers/composeClassNames';
import Item from '../Item/Item';
import type { ItemAttributes, ItemInset } from '../Item/types';
import type { MessageContract } from './Message.contract';
import { MessagePendingContext } from './MessageContext';

export type MessageProps = Omit<MessageContract, 'ref'> &
	ItemAttributes & {
		/**
		 * Adds space above and below the message, for a list of separate messages such as a panel's threads or discussions.
		 */
		insetBlock?: ItemInset;
		/**
		 * Draws a rule under the message, for a list of separate messages that needs a line between them.
		 */
		divided?: boolean;
	};

function Message({
	className,
	clickable,
	hoverable = true,
	sequential,
	isSelected,
	isEditing,
	isPending,
	isFailed,
	// The web detects no long press: the application reveals what a long press reaches, on hover and on focus
	onLongPress: _onLongPress,
	...props
}: MessageProps) {
	return (
		<MessagePendingContext.Provider value={!!isPending}>
			<Item
				{...props}
				align='start'
				inset='lg'
				multiline
				hoverable={hoverable}
				interactive={clickable}
				selected={isSelected}
				editing={isEditing}
				failed={isFailed}
				className={cx(
					cxx('rcx-message')({
						sequential: !!sequential,
						editing: !!isEditing,
						pending: !!isPending,
						failed: !!isFailed,
					}),
					className,
				)}
			/>
		</MessagePendingContext.Provider>
	);
}

export default Message;
