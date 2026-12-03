import { Callout } from '@rocket.chat/fuselage';
import {
	ContextualbarContent,
	ContextualbarFooter,
	ContextualbarScrollableContent,
	FormSkeleton,
	GenericError,
	GenericNoResults,
	InfoPanel,
	InfoPanelField,
	InfoPanelLabel,
	InfoPanelSection,
	InfoPanelText,
	InfoPanelTitle,
	UserCardRole,
	UserCardRoles,
	UserInfoAvatar,
	useUserDisplayName,
} from '@rocket.chat/ui-client';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import UserContextFooter from './UserContextFooter';
import { normalizeUsername } from '../../../../../lib/utils/normalizeUsername';
import { useFormatDate } from '../../../../hooks/useFormatDate';
import ReportReason from '../helpers/ReportReason';
import ReportReasonList from '../layout/ReportReasonList';

export type UserReportInfoProps = { userId: string };

const UserReportInfo = ({ userId }: UserReportInfoProps) => {
	const { t } = useTranslation();
	const getUserReports = useEndpoint('GET', '/v1/moderation.user.reportsByUserId');
	const formatDateAndTime = useFormatDate();

	const {
		data: report,
		refetch: reloadUsersReports,
		isLoading,
		isSuccess,
		isError,
		dataUpdatedAt,
	} = useQuery({
		queryKey: ['moderation', 'userReports', 'fetchDetails', userId],
		queryFn: async () => getUserReports({ userId }),
	});

	const username = report?.user?.username ? normalizeUsername(report.user.username) : undefined;
	const displayName = useUserDisplayName({ name: report?.user?.name, username });

	const userEmails = useMemo(() => {
		if (!report?.user?.emails) {
			return [];
		}
		return report.user.emails.map((email) => email.address);
	}, [report]);

	if (isError) {
		return <GenericError icon='warning' buttonAction={() => reloadUsersReports()} />;
	}

	if (isLoading) {
		return (
			<ContextualbarContent>
				<FormSkeleton />
			</ContextualbarContent>
		);
	}

	return (
		<>
			<ContextualbarScrollableContent>
				{isSuccess && report.reports.length > 0 && (
					<>
						{report.user ? (
							<InfoPanel>
								<InfoPanelSection>
									<InfoPanelTitle
										icon={username && <UserInfoAvatar key={dataUpdatedAt} username={username} etag={report.user.avatarETag} size='x48' />}
										title={displayName ?? ''}
									/>
								</InfoPanelSection>
								<InfoPanelSection>
									{username && username !== report.user.name && (
										<InfoPanelField>
											<InfoPanelLabel>{t('Username')}</InfoPanelLabel>
											<InfoPanelText>{username}</InfoPanelText>
										</InfoPanelField>
									)}
									<InfoPanelField>
										<InfoPanelLabel>{t('Roles')}</InfoPanelLabel>
										<UserCardRoles>
											{report.user.roles.map((role, index) => (
												<UserCardRole key={index}>{role}</UserCardRole>
											))}
										</UserCardRoles>
									</InfoPanelField>
									<InfoPanelField>
										<InfoPanelLabel>{t('Email')}</InfoPanelLabel>
										<InfoPanelText>{userEmails.join(', ')}</InfoPanelText>
									</InfoPanelField>
									<InfoPanelField>
										<InfoPanelLabel>{t('Created_at')}</InfoPanelLabel>
										<InfoPanelText>{formatDateAndTime(report.user.createdAt)}</InfoPanelText>
									</InfoPanelField>
								</InfoPanelSection>
							</InfoPanel>
						) : (
							<Callout type='warning' icon='warning'>
								{t('Moderation_User_deleted_warning')}
							</Callout>
						)}
						<ReportReasonList>
							{report.reports.map((report, ind) => (
								<ReportReason
									key={ind}
									ind={ind + 1}
									uinfo={report.reportedBy?.username}
									msg={report.description}
									ts={new Date(report.ts)}
								/>
							))}
						</ReportReasonList>
					</>
				)}
				{isSuccess && report.reports.length === 0 && <GenericNoResults title={t('No_user_reports')} icon='user' />}
			</ContextualbarScrollableContent>
			{isSuccess && report.reports.length > 0 && (
				<ContextualbarFooter>
					<UserContextFooter userId={userId} deleted={!report.user} />
				</ContextualbarFooter>
			)}
		</>
	);
};

export default UserReportInfo;
