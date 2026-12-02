import type { HTMLAttributes, ReactNode, RefAttributes } from 'react';
import { Pressable } from 'react-native';

export type MessageReactionProps = RefAttributes<HTMLDivElement> & {
	mine?: boolean;
	children?: ReactNode;
} & HTMLAttributes<HTMLDivElement>;

function MessageReaction({ mine, children, className: _className, onClick }: MessageReactionProps) {
	return (
		<Pressable
			onPress={onClick as any}
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				paddingHorizontal: 6,
				paddingVertical: 2,
				borderRadius: 12,
				borderWidth: 1,
				borderColor: mine ? '#156FF5' : '#E4E7EA',
				backgroundColor: mine ? '#E8F2FF' : 'transparent',
				gap: 4,
			}}
			accessibilityRole='button'
		>
			{children}
		</Pressable>
	);
}

export default MessageReaction;
