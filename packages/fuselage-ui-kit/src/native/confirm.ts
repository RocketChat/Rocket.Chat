import type * as UiKit from '@rocket.chat/ui-kit';
import { useEffect, useRef } from 'react';
import { Alert } from 'react-native';

/** Runs the effect of an element once its confirmation dialog, if it has one, is accepted, unless the element was replaced meanwhile. */
export const useConfirmThen = (identity: string) => {
	const identityRef = useRef<string | undefined>(identity);
	useEffect(() => {
		identityRef.current = identity;
		return () => {
			identityRef.current = undefined;
		};
	}, [identity]);

	return (confirm: UiKit.ConfirmationDialog | undefined, effect: () => void) => {
		if (!confirm) {
			effect();
			return;
		}

		const asked = identityRef.current;
		// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unresolved in the lint environment
		Alert.alert(confirm.title.text, confirm.text.text, [
			{ text: confirm.deny.text, style: 'cancel' },
			{
				text: confirm.confirm.text,
				style: confirm.style === 'danger' ? 'destructive' : 'default',
				onPress: () => {
					if (identityRef.current === asked) effect();
				},
			},
		]);
	};
};
