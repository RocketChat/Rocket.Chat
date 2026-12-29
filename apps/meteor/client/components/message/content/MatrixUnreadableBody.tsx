import { MessageBody } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import { matrixReadLabel, type MatrixMessage } from '../../../lib/e2ee/matrix/MatrixFailures';

const MatrixUnreadableBody = ({ error }: { error: MatrixMessage['matrixError'] }) => {
	const { t } = useTranslation();

	return (
		<MessageBody role='document' aria-roledescription={t('message_body')}>
			{t(matrixReadLabel(error))}
		</MessageBody>
	);
};

export default MatrixUnreadableBody;
