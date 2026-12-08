import {
	Box,
	Button,
	ButtonGroup,
	Callout,
	ProgressBar,
	Skeleton,
	StatesAction,
	StatesIcon,
	StatesSubtitle,
	Text,
	ToggleSwitch,
} from '@rocket.chat/fuselage';
import { ContextualbarContent, ContextualbarFooter, links, useIsEnterprise } from '@rocket.chat/ui-client';
import { useEndpoint, useSetting } from '@rocket.chat/ui-contexts';
import { useMutation } from '@tanstack/react-query';
import { useId } from 'react';
import { Trans, useTranslation } from 'react-i18next';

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
			<Box paddingInline={16} paddingBlock={8}>
				<Skeleton />
				<Skeleton />
				<Skeleton />
				<Skeleton />
				<Skeleton />
			</Box>
		);
	}
	if (result.isError || disablePresenceService.isError) {
		return (
			<Box display='flex' flexDirection='column' alignItems='center' paddingBlock={20} color='default'>
				<StatesIcon name='circle-exclamation' />
				<StatesSubtitle>{t('Unable_to_load_active_connections')}</StatesSubtitle>
				<StatesAction icon='reload' onClick={() => result.refetch()}>
					{t('Retry')}
				</StatesAction>
			</Box>
		);
	}

	const { current, max, percentage } = result.data;

	return (
		<>
			<ContextualbarContent>
				<Box display='flex' flexDirection='column' gap={16} paddingBlock={16} flexGrow={1}>
					<Box display='flex' justifyContent='space-between'>
						<Text id={serviceStatusLabelId} fontScale='p1'>{t('Service_status')}</Text>
						<ToggleSwitch
							aria-labelledby={serviceStatusLabelId}
							disabled={disablePresenceService.isPending || !presenceDisabled || percentage === 100}
							checked={!presenceDisabled}
							onChange={() => disablePresenceService.mutate()}
						/>
					</Box>
					<Box display='flex' fontScale='c1' justifyContent='space-between'>
						<Box>{t('Active_connections')}</Box>
						<Box>{license?.isEnterprise ? current : `${current}/${max}`}</Box>
					</Box>
					{!license?.isEnterprise && <ProgressBar percentage={percentage} variant={percentage > 80 ? 'danger' : 'success'} />}
					{presenceDisabled && (
						<Callout type='danger' title={t('Service_disabled')}>
							{t('Service_disabled_description')}
						</Callout>
					)}
				</Box>
				<Box display='flex' flexDirection='column' marginBlock={16}>
					{license?.isEnterprise ? (
						<>
							<Box fontScale='p2' marginBlock={8}>
								{t('Premium_cap_description')}
							</Box>
							<Box fontScale='p2' marginBlock={8}>
								<Trans i18nKey='Larger_amounts_of_active_connections'>
									For larger amounts of active connections you can consider our
									<Box is='a' href={links.scaling} target='_blank' color='info'>
										multiple instance solutions
									</Box>
									.
								</Trans>
							</Box>
						</>
					) : (
						<>
							<Box fontScale='p2' marginBlock={8}>
								{t('Community_cap_description')}
							</Box>
							<Box fontScale='p2' marginBlock={8}>
								{t('Premium_cap_description')}
							</Box>
						</>
					)}
				</Box>
			</ContextualbarContent>
			{!license?.isEnterprise && (
				<Box borderBlockStartWidth='default' borderBlockColor='extra-light'>
					<ContextualbarFooter>
						<ButtonGroup stretch vertical>
							<Button variant='primary' is='a' href={links.enterprise} target='_blank'>
								{t('More_about_Premium_plans')}
							</Button>
						</ButtonGroup>
					</ContextualbarFooter>
				</Box>
			)}
		</>
	);
};

export default CustomUserStatusService;
