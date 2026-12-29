import { Text } from 'react-native';

export function Unsupported({ type }: { type: string }) {
	if (!__DEV__) return null;

	return (
		<Text
			style={{
				fontSize: 11,
				color: '#9b2c2c',
				backgroundColor: '#fff5f5',
				borderColor: '#feb2b2',
				borderWidth: 1,
				borderRadius: 4,
				padding: 4,
				alignSelf: 'flex-start',
			}}
		>
			not supported yet: {type}
		</Text>
	);
}
