import { Alert } from 'react-native';

type ConfirmationStrings = {
	title: string;
	text: string;
	confirm: string;
	deny: string;
	style: 'primary' | 'danger';
};

export const askConfirmation = ({ title, text, confirm, deny, style }: ConfirmationStrings): Promise<boolean> =>
	new Promise((resolve) => {
		Alert.alert(title, text, [
			{ text: deny, style: 'cancel', onPress: () => resolve(false) },
			{ text: confirm, style: style === 'danger' ? 'destructive' : 'default', onPress: () => resolve(true) },
		]);
	});
