import {
	Button,
	ButtonGroup,
	Callout,
	Divider,
	ProgressBar,
	Skeleton,
	Stack,
	States,
	StatesAction,
	StatesIcon,
	StatesSubtitle,
	Text,
	ToggleSwitch,
} from '@rocket.chat/fuselage';
import { ContextualbarContent, ContextualbarFooter, ExternalLink, links, useIsEnterprise } from '@rocket.chat/ui-client';
import { useEndpoint, useSetting } from '@rocket.chat/ui-contexts';
import { useMutation } from '@tanstack/react-query';
import { useId } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import PresenceServiceLayout from './layout/PresenceServiceLayout';
import { useActiveConnections } from '../../hooks/useActiveConnections';

const CustomUserStatusService = () => {
	const { t } = useTranslation();
	const serviceStatusLabelId = useId();
	const result = useActiveConnections();
	const presenceDisabled = useSetting('Presence_broadcast_disabled', false);
	const togglePresenceServiceEndpoint = useEndpoint('POST', '/v1/presence.enableBroadcast');
	const disablePresenceService = useMutation({
		mutationFn: () => togglePresenceServiceEndpoint(),
	});
	const { data: license, isPending: licenseIsLoading } = useIsEnterprise();

	if (result.isPending || disablePresenceService.isPending || licenseIsLoading) {
		return (
			<ContextualbarContent spaced>
				<Skeleton />
				<Skeleton />
				<Skeleton />
				<Skeleton />
				<Skeleton />
			</ContextualbarContent>
		);
	}
	if (result.isError || disablePresenceService.isError) {
		return (
			<States>
				<StatesIcon name='circle-exclamation' />
				<StatesSubtitle>{t('Unable_to_load_active_connections')}</StatesSubtitle>
				<StatesAction icon='reload' onClick={() => result.refetch()}>
					{t('Retry')}
				</StatesAction>
			</States>
		);
	}

	const { current, max, percentage } = result.data;

	return (
		<>
			<ContextualbarContent>
				<PresenceServiceLayout
					status={
						<>
							<Stack direction='row' justify='space-between'>
								<Text id={serviceStatusLabelId} fontScale='p1'>
									{t('Service_status')}
								</Text>
								<ToggleSwitch
									aria-labelledby={serviceStatusLabelId}
									disabled={disablePresenceService.isPending || !presenceDisabled || percentage === 100}
									checked={!presenceDisabled}
									onChange={() => disablePresenceService.mutate()}
								/>
							</Stack>
							<Stack direction='row' justify='space-between'>
								<Text fontScale='c1'>{t('Active_connections')}</Text>
								<Text fontScale='c1'>{license?.isEnterprise ? current : `${current}/${max}`}</Text>
							</Stack>
							{!license?.isEnterprise && <ProgressBar percentage={percentage} variant={percentage > 80 ? 'danger' : 'success'} />}
							{presenceDisabled && (
								<Callout type='danger' title={t('Service_disabled')}>
									{t('Service_disabled_description')}
								</Callout>
							)}
						</>
					}
					plan={
						license?.isEnterprise ? (
							<>
								<Text is='p' fontScale='p2'>
									{t('Premium_cap_description')}
								</Text>
								<Text is='p' fontScale='p2'>
									<Trans i18nKey='Larger_amounts_of_active_connections'>
										For larger amounts of active connections you can consider our
										<ExternalLink to={links.scaling}>multiple instance solutions</ExternalLink>.
									</Trans>
								</Text>
							</>
						) : (
							<>
								<Text is='p' fontScale='p2'>
									{t('Community_cap_description')}
								</Text>
								<Text is='p' fontScale='p2'>
									{t('Premium_cap_description')}
								</Text>
							</>
						)
					}
				/>
			</ContextualbarContent>
			{!license?.isEnterprise && (
				<>
					<Divider flush />
					<ContextualbarFooter>
						<ButtonGroup stretch vertical>
							<Button variant='primary' is='a' href={links.enterprise} target='_blank'>
								{t('More_about_Premium_plans')}
							</Button>
						</ButtonGroup>
					</ContextualbarFooter>
				</>
			)}
		</>
	);
};

export default CustomUserStatusService;
