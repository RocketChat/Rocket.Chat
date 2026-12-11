import type * as UiKit from '@rocket.chat/ui-kit';
import { Alert } from 'react-native';

/** Runs the effect of an element once its confirmation dialog, if it has one, is accepted. */
export const confirmThen = (confirm: UiKit.ConfirmationDialog | undefined, effect: () => void) => {
	if (!confirm) {
		effect();
		return;
	}

	// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unresolved in the lint environment
	Alert.alert(confirm.title.text, confirm.text.text, [
		{ text: confirm.deny.text, style: 'cancel' },
		{ text: confirm.confirm.text, style: confirm.style === 'danger' ? 'destructive' : 'default', onPress: effect },
	]);
};
