import type { IEncryptedContentFederation } from '@rocket.chat/core-typings';
import type { MatrixMessage } from '@rocket.chat/e2ee-matrix/MatrixFailures';
import { MessageBody } from '@rocket.chat/fuselage';
import { truncateString } from '@rocket.chat/tools';
import { useUserSubscription } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import { MEGOLM_ALGORITHM } from '../../../../lib/isMatrixEncryptedMessage';
import { useMatrixQuote } from '../hooks/useMatrixQuote';
import AttachmentAuthor from './attachments/structure/AttachmentAuthor';
import AttachmentAuthorName from './attachments/structure/AttachmentAuthorName';
import AttachmentContent from './attachments/structure/AttachmentContent';
import AttachmentDetails from './attachments/structure/AttachmentDetails';

export function isReadable(
	message: MatrixMessage & { ignored?: boolean },
): message is MatrixMessage & { content: IEncryptedContentFederation } {
	return (
		message.t === 'e2e' &&
		message.e2e === 'done' &&
		message.content?.algorithm === MEGOLM_ALGORITHM &&
		!message._hidden &&
		!message.ignored &&
		!message.temp &&
		!message.matrixError &&
		(message.matrixText === true || !!message.matrixMedia)
	);
}

const MatrixQuotePreview = ({ rid, eventId, compact }: { rid: string; eventId: string; compact?: boolean }) => {
	const { t } = useTranslation();
	const target = useMatrixQuote(rid, eventId);
	const subscription = useUserSubscription(rid);
	const original = target && isReadable(target) && !subscription?.ignored?.includes(target.u._id) ? target : undefined;
	const author = original && (original.u.name || original.u.username || original.federation?.sender);
	const text = original?.msg
		? truncateString(original.msg, compact ? 64 : 160).replace(/\s+/g, ' ')
		: t(original?.matrixMedia ? 'Message_with_attachment' : 'Federation_Matrix_Quote_unavailable');

	if (compact) {
		return (
			<>
				{' '}
				<q data-testid='matrix-quote' dir='auto'>
					{author && (
						<strong>
							<bdi>{author}</bdi>:{' '}
						</strong>
					)}
					<bdi>{text}</bdi>
				</q>
			</>
		);
	}

	return (
		<AttachmentContent>
			<AttachmentDetails
				is='blockquote'
				aria-label={t('Quote')}
				data-testid='matrix-quote'
				borderRadius='medium'
				borderWidth='default'
				borderStyle='solid'
				borderColor='extra-light'
				borderInlineStartColor='light'
			>
				{author && (
					<AttachmentAuthor>
						<AttachmentAuthorName dir='auto'>{author}</AttachmentAuthorName>
					</AttachmentAuthor>
				)}
				<MessageBody dir='auto'>{text}</MessageBody>
			</AttachmentDetails>
		</AttachmentContent>
	);
};

export default MatrixQuotePreview;
