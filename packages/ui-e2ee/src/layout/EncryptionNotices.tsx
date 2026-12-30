import { Stack } from '@rocket.chat/fuselage';

import EncryptionNoticeItem, { type EncryptionNotice } from './EncryptionNoticeItem.js';

/** Notices that report one status together. */
export type EncryptionNoticeGroup = {
	id: string;
	status: string;
	announce?: 'status' | 'polite';
	notices: (EncryptionNotice | EncryptionNoticeGroup)[];
};

export type EncryptionNoticesProps = { notices: (EncryptionNotice | EncryptionNoticeGroup)[] };

const EncryptionNotices = ({ notices }: EncryptionNoticesProps) => (
	<>
		{notices.map((notice, index) => {
			if (!('notices' in notice)) return <EncryptionNoticeItem key={notice.id ?? index} notice={notice} />;
			const { id, status, announce, notices } = notice;
			return (
				<Stack
					key={id}
					gap='x8'
					data-testid={id}
					data-status={status}
					role={announce === 'status' ? 'status' : undefined}
					aria-live={announce === 'polite' ? 'polite' : undefined}
				>
					<EncryptionNotices notices={notices} />
				</Stack>
			);
		})}
	</>
);

export default EncryptionNotices;
