import { Button } from '@rocket.chat/fuselage';
import { useToggle } from '@rocket.chat/fuselage-hooks';
import type { ReactNode } from 'react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import ReportReasonDisclosure from '../layout/ReportReasonDisclosure';
import ReportReasonList from '../layout/ReportReasonList';

export type ReportReasonCollapsibleProps = { children: ReactNode };

const ReportReasonCollapsible = ({ children }: ReportReasonCollapsibleProps) => {
	const [isOpen, setIsOpen] = useToggle(false);
	const { t } = useTranslation();
	const reasonsId = useId();

	const toggle = () => setIsOpen((prev) => !prev);

	return (
		<ReportReasonDisclosure
			button={
				<Button size='small' onClick={toggle} aria-expanded={isOpen} aria-controls={reasonsId}>
					{isOpen ? t('Moderation_Hide_reports') : t('Moderation_Show_reports')}
				</Button>
			}
		>
			{isOpen && <ReportReasonList id={reasonsId}>{children}</ReportReasonList>}
		</ReportReasonDisclosure>
	);
};

export default ReportReasonCollapsible;
