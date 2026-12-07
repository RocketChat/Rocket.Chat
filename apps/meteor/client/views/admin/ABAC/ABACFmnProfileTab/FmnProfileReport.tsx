import { Button, Callout, Text } from '@rocket.chat/fuselage';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import type { FmnProfileTarget } from './fmnProfileDeviations';
import { FMN_PROFILE_TARGET_LABELS, fmnProfileDeviationGuide } from './fmnProfileDeviations';
import FmnProfileDeviationList from './layout/FmnProfileDeviationList';

export type FmnProfileReportProps = {
	on: boolean;
	deviations: { id: string; detail: string }[];
	onOpen: (target: FmnProfileTarget) => void;
};

/**
 * Whether the workspace runs the FMN Spiral 6 profile, and each setting that keeps it from the profile with what to
 * change.
 */
const FmnProfileReport = ({ on, deviations, onOpen }: FmnProfileReportProps) => {
	const { t } = useTranslation();
	const listTitleId = useId();

	if (!on) {
		return (
			<Callout
				type='info'
				title={t('XMPP_FMN_Profile_Off')}
				actions={
					<Button size='small' onClick={() => onOpen('xmpp-settings')}>
						{t(FMN_PROFILE_TARGET_LABELS['xmpp-settings'])}
					</Button>
				}
			>
				{t('XMPP_FMN_Profile_Off_Description')}
			</Callout>
		);
	}

	if (!deviations.length) {
		return (
			<Callout type='success' title={t('XMPP_FMN_Profile_Met')}>
				{t('XMPP_FMN_Profile_Met_Description')}
			</Callout>
		);
	}

	return (
		<>
			<Text is='h3' fontScale='h5' id={listTitleId}>
				{t('XMPP_FMN_Profile_Deviations', { count: deviations.length })}
			</Text>
			<FmnProfileDeviationList aria-labelledby={listTitleId}>
				{deviations.map(({ id, detail }) => {
					const guide = fmnProfileDeviationGuide(id);
					return (
						<li key={id}>
							<Callout
								type='warning'
								title={guide ? t(guide.title) : id}
								actions={
									guide && (
										<Button size='small' onClick={() => onOpen(guide.target)}>
											{t(FMN_PROFILE_TARGET_LABELS[guide.target])}
										</Button>
									)
								}
							>
								<Text is='p'>{detail}</Text>
								{guide && <Text is='p'>{t(guide.fix)}</Text>}
							</Callout>
						</li>
					);
				})}
			</FmnProfileDeviationList>
		</>
	);
};

export default FmnProfileReport;
