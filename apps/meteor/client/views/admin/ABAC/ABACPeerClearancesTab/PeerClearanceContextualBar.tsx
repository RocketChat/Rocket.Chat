import { ContextualbarClose, ContextualbarHeader, ContextualbarTitle } from '@rocket.chat/ui-client';
import { useEndpoint, useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import type { PeerClearanceFormData } from './PeerClearanceForm';
import PeerClearanceForm from './PeerClearanceForm';
import { toAttributeMap } from '../../../../components/ABAC/AbacRoomCreation/AbacAttributesStep';
import { ABACQueryKeys } from '../../../../lib/queryKeys';

export type PeerClearanceContextualBarProps = {
	/** The clearance being edited; a new one is added when absent */
	peer?: { domain: string; attributes: { key: string; values: string[] }[] };
	onClose: () => void;
};

/**
 * Adds a clearance for a remote XMPP server, or changes the one it holds.
 */
const PeerClearanceContextualBar = ({ peer, onClose }: PeerClearanceContextualBarProps) => {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const dispatchToastMessage = useToastMessageDispatch();

	const methods = useForm<PeerClearanceFormData>({
		defaultValues: {
			domain: peer?.domain ?? '',
			attributes: peer?.attributes.length ? peer.attributes : [{ key: '', values: [] }],
		},
		mode: 'onChange',
	});
	const domain = useWatch({ control: methods.control, name: 'domain' });
	const setClearance = useEndpoint('PUT', '/v1/abac/xmpp/peers/:domain/clearance', { domain: domain.trim() });

	const saveMutation = useMutation({
		mutationFn: ({ attributes }: PeerClearanceFormData) => setClearance({ attributes: toAttributeMap(attributes) }),
		onSuccess: ({ peer: saved }) => {
			dispatchToastMessage({ type: 'success', message: t('ABAC_Xmpp_Peer_Clearance_Saved', { domain: saved._id }) });
			onClose();
		},
		onError: (error) => {
			dispatchToastMessage({ type: 'error', message: error });
		},
		onSettled: () => {
			void queryClient.invalidateQueries({ queryKey: ABACQueryKeys.xmppPeers.all() });
		},
	});

	return (
		<>
			<ContextualbarHeader>
				<ContextualbarTitle>{t(peer ? 'ABAC_Xmpp_Peer_Clearance_Edit' : 'ABAC_Xmpp_Peer_Clearance_Add')}</ContextualbarTitle>
				<ContextualbarClose onClick={onClose} />
			</ContextualbarHeader>
			<FormProvider {...methods}>
				<PeerClearanceForm
					isEditing={!!peer}
					isSaving={saveMutation.isPending}
					onSave={(data) => saveMutation.mutate(data)}
					onClose={onClose}
				/>
			</FormProvider>
		</>
	);
};

export default PeerClearanceContextualBar;
