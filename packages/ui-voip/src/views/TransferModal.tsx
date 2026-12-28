import {
	Box,
	Button,
	Modal,
	ModalClose,
	ModalContent,
	ModalFooter,
	ModalFooterControllers,
	ModalHeader,
	ModalTitle,
} from '@rocket.chat/fuselage';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PeerAutocomplete, PeerInfo } from '../components';
import { usePeerAutocomplete, type PeerInfo as PeerInfoType } from '../context';
import { isExternalPeer } from '../utils/isExternalPeer';
import { isInternalPeer } from '../utils/isInternalPeer';
import { isUnknownPeer } from '../utils/isUnknownPeer';

export type TransferModalProps = {
	onCancel(): void;
	onConfirm(kind: 'user' | 'sip', peer: { displayName: string; id: string }): Promise<void>;
};

const TransferModal = ({ onCancel, onConfirm }: TransferModalProps) => {
	const { t } = useTranslation();

	const modalId = useId();

	const [peer, setPeer] = useState<PeerInfoType | undefined>(undefined);
	const [error, setError] = useState<string | undefined>(undefined);
	const [transferring, setTransferring] = useState(false);

	const autocomplete = usePeerAutocomplete(setPeer, peer);

	const onChangeValue = (value: string | string[]) => {
		if (error) {
			setError(undefined);
		}
		autocomplete.onChangeValue(value);
	};

	const transfer = async (kind: 'user' | 'sip', target: { displayName: string; id: string }) => {
		setTransferring(true);
		try {
			await onConfirm(kind, target);
		} catch (transferError) {
			setError(transferError instanceof Error ? transferError.message : t('Call_transfer_failed'));
			setTransferring(false);
		}
	};

	const confirm = () => {
		if (!peer) {
			setError(t('Field_required'));
			return;
		}

		setError(undefined);

		if (isInternalPeer(peer)) {
			void transfer('user', { id: peer.userId, displayName: peer.displayName });
			return;
		}

		if (isExternalPeer(peer)) {
			void transfer('sip', { id: peer.number, displayName: peer.number });
			return;
		}

		throw new Error('Peer info is missing userId and/or number');
	};

	return (
		<Modal open aria-labelledby={modalId}>
			<ModalHeader>
				<ModalTitle id={modalId}>{t('Transfer_call')}</ModalTitle>
				<ModalClose aria-label={t('Close')} onClick={onCancel} />
			</ModalHeader>
			<ModalContent>
				<PeerAutocomplete {...autocomplete} error={error} onChangeValue={onChangeValue} />
				{peer && !isUnknownPeer(peer) && (
					<Box marginBlock={8}>
						<PeerInfo {...peer} />
					</Box>
				)}
			</ModalContent>
			<ModalFooter>
				<ModalFooterControllers>
					<Button variant='secondary' onClick={onCancel}>
						{t('Cancel')}
					</Button>
					<Button variant='danger' onClick={confirm} icon='phone-off' loading={transferring}>
						{t('Hang_up_and_transfer_call')}
					</Button>
				</ModalFooterControllers>
			</ModalFooter>
		</Modal>
	);
};

export default TransferModal;
