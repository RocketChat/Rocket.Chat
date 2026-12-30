import type { IMessage } from '@rocket.chat/core-typings';
import { Stack } from '@rocket.chat/fuselage';
import { useSetting } from '@rocket.chat/ui-contexts';

import Emoji from '../../../../components/Emoji';
import TagList from '../../../../components/TagList';

export type ReactionsProps = { reactions: Required<IMessage>['reactions'] };

const Reactions = ({ reactions }: ReactionsProps) => {
	const useRealName = useSetting('UI_Use_Real_Name');

	return (
		<Stack is='ul' gap='x16'>
			{Object.entries(reactions).map(([reaction, { names = [], usernames }]) => (
				<Stack is='li' key={reaction} direction='row' align='center' gap='x8'>
					<Emoji emojiHandle={reaction} />
					<TagList variant='primary' tags={usernames.map((username, i) => (useRealName ? names[i] || username : username))} />
				</Stack>
			))}
		</Stack>
	);
};

export default Reactions;
