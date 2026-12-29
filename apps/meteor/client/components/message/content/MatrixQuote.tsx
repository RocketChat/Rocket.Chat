import type { MatrixMessage } from '@rocket.chat/e2ee-matrix/MatrixFailures';
import { matrixReplyTarget } from '@rocket.chat/e2ee-matrix/MatrixThread';

import MatrixQuotePreview, { isReadable } from './MatrixQuotePreview';

const MatrixQuote = ({ message, compact }: { message: MatrixMessage; compact?: boolean }) => {
	if (!isReadable(message) || !message.federation?.eventId) return null;
	const eventId = matrixReplyTarget(message.content['m.relates_to'], message.federation.eventId);
	return eventId ? <MatrixQuotePreview key={`${message.rid}:${eventId}`} rid={message.rid} eventId={eventId} compact={compact} /> : null;
};

export default MatrixQuote;
