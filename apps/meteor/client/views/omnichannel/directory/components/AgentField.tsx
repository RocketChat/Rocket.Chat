import type { IOmnichannelRoom } from '@rocket.chat/core-typings';
import { UserAvatar } from '@rocket.chat/ui-avatar';
import { FormSkeleton, InfoPanelField, InfoPanelLabel } from '@rocket.chat/ui-client';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { UserStatus } from '../../../../components/UserStatus';
import Info from '../../components/Info';
import AgentInfoDetails from '../../components/layout/AgentInfoDetails';

export type AgentFieldProps = {
	agent: IOmnichannelRoom['servedBy'];
	isSmall?: boolean;
};

const AgentField = ({ agent, isSmall = false }: AgentFieldProps) => {
	const { t } = useTranslation();
	const { username = '' } = agent ?? {};
	const getUserInfo = useEndpoint('GET', '/v1/users.info');
	const { data, isLoading } = useQuery({
		queryKey: ['/v1/users.info', username],
		queryFn: () => getUserInfo({ username }),
	});

	if (isLoading) {
		return <FormSkeleton pi={24} />;
	}

	const {
		user: { name, status },
	} = data ?? { user: {} };

	const displayName = name || username;

	return (
		<InfoPanelField>
			<InfoPanelLabel>{t('Agent')}</InfoPanelLabel>
			<Info style={{ display: 'flex' }}>
				<UserAvatar size={isSmall ? 'x28' : 'x40'} username={username || ''} />
				<AgentInfoDetails marginInlineStart='x8' name={displayName} shortName={username} status={<UserStatus status={status} />} />
			</Info>
		</InfoPanelField>
	);
};

export default AgentField;
