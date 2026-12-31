import type { IDirectoryUserResult, IUser, Serialized } from '@rocket.chat/core-typings';
import { UserAvatar } from '@rocket.chat/ui-avatar';
import { GenericTableRow, GenericTableCell } from '@rocket.chat/ui-client';
import type { KeyboardEvent, MouseEvent } from 'react';

import IdentityCell from '../../../../../components/IdentityCell';
import MarkdownText from '../../../../../components/MarkdownText';
import { useFormatDate } from '../../../../../hooks/useFormatDate';

export type UsersTableRowProps = {
	user: Serialized<IDirectoryUserResult> & { domain?: string };
	onClick: (username: IUser['username']) => (e: KeyboardEvent | MouseEvent) => void;
	mediaQuery: boolean;
	federation: boolean;
	canViewFullOtherUserInfo: boolean;
};

const UsersTableRow = ({
	user: { createdAt, emails, domain, _id, username, name, bio, avatarETag, nickname },
	onClick,
	mediaQuery,
	federation,
	canViewFullOtherUserInfo,
}: UsersTableRowProps) => {
	const formatDate = useFormatDate();

	return (
		<GenericTableRow key={_id} onKeyDown={onClick(username)} onClick={onClick(username)} tabIndex={0} role='link' action>
			<GenericTableCell>
				<IdentityCell
					media={username && <UserAvatar size='x40' username={username} etag={avatarETag} />}
					title={
						<>
							{name || username}
							{nickname && ` (${nickname})`}
						</>
					}
					subtitle={name && `@${username}`}
				>
					{bio && <MarkdownText variant='inlineWithoutBreaks' fontScale='p2' color='hint' withTruncatedText content={bio} />}
				</IdentityCell>
			</GenericTableCell>
			{mediaQuery && canViewFullOtherUserInfo && <GenericTableCell truncate>{emails?.length && emails[0].address}</GenericTableCell>}
			{federation && <GenericTableCell truncate>{domain}</GenericTableCell>}
			{mediaQuery && (
				<GenericTableCell color='hint' truncate>
					{formatDate(createdAt)}
				</GenericTableCell>
			)}
		</GenericTableRow>
	);
};

export default UsersTableRow;
