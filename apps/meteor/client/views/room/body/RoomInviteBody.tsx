import type { IInviteSubscription } from '@rocket.chat/core-typings';
import {
	Button,
	Chip,
	Stack,
	States,
	StatesActions,
	StatesIcon,
	StatesLink,
	StatesSubtitle,
	StatesTitle,
	Text,
} from '@rocket.chat/fuselage';
import { UserAvatar } from '@rocket.chat/ui-avatar';
import { useTranslation } from 'react-i18next';

import RoomStateFrame from '../layout/RoomStateFrame';

export type RoomInviteBodyProps = {
	isLoading?: boolean;
	inviter: IInviteSubscription['inviter'];
	infoLink?: {
		label: string;
		href: string;
	};
	onAccept: () => void;
	onReject: () => void;
};

const RoomInviteBody = ({ inviter, infoLink, isLoading, onAccept, onReject }: RoomInviteBodyProps) => {
	const { t } = useTranslation();
	const { name, username } = inviter;

	return (
		<RoomStateFrame>
			<States>
				<StatesIcon name='mail' />
				<StatesTitle>{t('Message_request')}</StatesTitle>
				<StatesSubtitle>
					<Stack direction='column' align='center' gap='x8'>
						<Text>{t('You_have_been_invited_to_have_a_conversation_with')}</Text>
						<Chip>
							<UserAvatar username={username} size='x16' /> {name || username}
						</Chip>
					</Stack>
				</StatesSubtitle>
				<StatesActions>
					<Button variant='secondary-danger' loading={isLoading} onClick={onReject}>
						{t('Reject')}
					</Button>
					<Button loading={isLoading} onClick={onAccept}>
						{t('Accept')}
					</Button>
				</StatesActions>
				{infoLink && <StatesLink href={infoLink.href}>{infoLink.label}</StatesLink>}
			</States>
		</RoomStateFrame>
	);
};

export default RoomInviteBody;
