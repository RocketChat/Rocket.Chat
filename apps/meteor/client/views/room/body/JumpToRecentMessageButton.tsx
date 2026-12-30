import { Bubble } from '@rocket.chat/fuselage';

import JumpToRecentFrame from './layout/JumpToRecentFrame';

export type JumpToRecentMessageButtonProps = {
	visible: boolean;
	onClick: () => void;
	text: string;
};

const JumpToRecentMessageButton = ({ visible, onClick, text }: JumpToRecentMessageButtonProps) => (
	<JumpToRecentFrame visible={visible}>
		<Bubble icon='arrow-down' onClick={onClick}>
			{text}
		</Bubble>
	</JumpToRecentFrame>
);

export default JumpToRecentMessageButton;
