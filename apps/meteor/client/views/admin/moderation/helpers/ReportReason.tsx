import { Stack, Tag, Text } from '@rocket.chat/fuselage';

import { useFormatDate } from '../../../../hooks/useFormatDate';

export type ReportReasonProps = { ind: number; uinfo: string | undefined; msg: string; ts: Date };

const ReportReason = ({ ind, uinfo, msg, ts }: ReportReasonProps) => {
	const formatDate = useFormatDate();
	return (
		<Stack gap='x4' align='start'>
			<Tag variant='danger'>Report #{ind}</Tag>
			<Text fontScale='p2' breakWords>
				{msg}
			</Text>
			<Text is='p'>
				<Text is='span' fontScale='micro' color='info'>
					@{uinfo || 'rocket.cat'}
				</Text>{' '}
				<Text is='span' fontScale='micro' color='annotation'>
					{formatDate(ts)}
				</Text>
			</Text>
		</Stack>
	);
};

export default ReportReason;
