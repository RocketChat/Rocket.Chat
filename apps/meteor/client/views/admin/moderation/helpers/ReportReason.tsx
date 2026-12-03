import { Tag, Text } from '@rocket.chat/fuselage';

import { useFormatDate } from '../../../../hooks/useFormatDate';
import ReportReasonEntry from '../layout/ReportReasonEntry';

export type ReportReasonProps = { ind: number; uinfo: string | undefined; msg: string; ts: Date };

const ReportReason = ({ ind, uinfo, msg, ts }: ReportReasonProps) => {
	const formatDate = useFormatDate();
	return (
		<ReportReasonEntry
			label={<Tag variant='danger'>Report #{ind}</Tag>}
			meta={
				<>
					<Text is='span' fontScale='micro' color='info'>
						@{uinfo || 'rocket.cat'}
					</Text>{' '}
					<Text is='span' fontScale='micro' color='annotation'>
						{formatDate(ts)}
					</Text>
				</>
			}
		>
			{msg}
		</ReportReasonEntry>
	);
};

export default ReportReason;
