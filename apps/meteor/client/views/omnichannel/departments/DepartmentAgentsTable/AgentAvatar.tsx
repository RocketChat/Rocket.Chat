import { useMediaQuery } from '@rocket.chat/fuselage-hooks';
import { UserAvatar } from '@rocket.chat/ui-avatar';
import { IdentityCell } from '@rocket.chat/ui-client';
import { memo } from 'react';

export type AgentAvatarProps = { name: string; username: string; eTag?: string };

const AgentAvatar = ({ name, username, eTag }: AgentAvatarProps) => {
	const mediaQuery = useMediaQuery('(min-width: 1024px)');

	return (
		<IdentityCell
			media={<UserAvatar size={mediaQuery ? 'x28' : 'x40'} username={username} etag={eTag} />}
			title={name || username}
			subtitle={!mediaQuery && name && `@${username}`}
		/>
	);
};

export default memo(AgentAvatar);
