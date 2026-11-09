import type { MessageContract } from './Message.contract.js';
import { MessagePendingContext } from './MessageContext.js';
import { cx, cxx } from '../../helpers/composeClassNames.js';
import Item, { type ItemAttributes } from '../Item/Item.js';
import type { ItemInset } from '../Item/types.js';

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
				className={cx(
					cxx('rcx-message')({
						sequential: !!sequential,
						editing: !!isEditing,
						pending: !!isPending,
					}),
					className,
				)}
			/>
		</MessagePendingContext.Provider>
	);
}

export default Message;
