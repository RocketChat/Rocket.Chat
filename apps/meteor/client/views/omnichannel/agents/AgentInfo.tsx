import { ILivechatAgentStatus } from '@rocket.chat/core-typings';
import {
	ContextualbarClose,
	ContextualbarEmptyContent,
	ContextualbarHeader,
	ContextualbarScrollableContent,
	ContextualbarSkeletonBody,
	ContextualbarTitle,
	InfoPanel,
	InfoPanelActionGroup,
	InfoPanelAvatar,
	InfoPanelField,
	InfoPanelLabel,
	InfoPanelSection,
	InfoPanelText,
	InfoPanelTitle,
	UserInfoAvatar,
} from '@rocket.chat/ui-client';
import { useEndpoint, useRouter } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';
import type { HTMLAttributes } from 'react';
import { useTranslation } from 'react-i18next';

import AgentInfoAction from './AgentInfoAction';
import { useRemoveAgent } from './hooks/useRemoveAgent';
import { UserStatus } from '../../../components/UserStatus';
import { MaxChatsPerAgentDisplay } from '../additionalForms';

export type AgentInfoProps = {
	uid: string;
} & Omit<HTMLAttributes<HTMLElement>, 'is'>;

const AgentInfo = ({ uid }: AgentInfoProps) => {
	const { t } = useTranslation();
	const router = useRouter();
	const getAgentById = useEndpoint('GET', '/v1/livechat/users/agent/:_id', { _id: uid });
	const { data, isPending, isError } = useQuery({
		queryKey: ['livechat-getAgentInfoById', uid],
		queryFn: async () => getAgentById(),
		refetchOnWindowFocus: false,
	});

	const handleDelete = useRemoveAgent(uid);

	if (isPending) {
		return <ContextualbarSkeletonBody />;
	}

	if (isError || !data.user) {
		return <ContextualbarEmptyContent icon='user' title={t('User_not_found')} />;
	}

	const { username, statusLivechat, status: userStatus } = data.user;

	return (
		<>
			<ContextualbarHeader>
				<ContextualbarTitle>{t('User_Info')}</ContextualbarTitle>
				<ContextualbarClose onClick={() => router.navigate('/omnichannel/agents')} />
			</ContextualbarHeader>
			<ContextualbarScrollableContent>
				<InfoPanel>
					<InfoPanelSection>
						{username && (
							<InfoPanelAvatar>
								<UserInfoAvatar username={username} />
							</InfoPanelAvatar>
						)}
						<InfoPanelActionGroup>
							<AgentInfoAction
								key={t('Edit')}
								title={t('Edit')}
								label={t('Edit')}
								onClick={() => router.navigate(`/omnichannel/agents/edit/${uid}`)}
								icon='edit'
							/>
							<AgentInfoAction key={t('Remove')} title={t('Remove')} label={t('Remove')} onClick={handleDelete} icon='trash' />
						</InfoPanelActionGroup>
					</InfoPanelSection>
					{username && (
						<InfoPanelSection>
							<InfoPanelTitle title={username} icon={<UserStatus status={userStatus} />} />
						</InfoPanelSection>
					)}
					<InfoPanelSection>
						{statusLivechat && (
							<InfoPanelField>
								<InfoPanelLabel>{t('Livechat_status')}</InfoPanelLabel>
								<InfoPanelText>{statusLivechat === ILivechatAgentStatus.AVAILABLE ? t('Available') : t('Not_Available')}</InfoPanelText>
							</InfoPanelField>
						)}
						{MaxChatsPerAgentDisplay && (
							<MaxChatsPerAgentDisplay maxNumberSimultaneousChat={data.user.livechat?.maxNumberSimultaneousChat} />
						)}
					</InfoPanelSection>
				</InfoPanel>
			</ContextualbarScrollableContent>
		</>
	);
};

export default AgentInfo;
