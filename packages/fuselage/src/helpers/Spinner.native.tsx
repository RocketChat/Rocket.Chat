import { ActivityIndicator, StyleSheet } from 'react-native';

type SpinnerProps = {
	'style'?: unknown;
	'aria-label'?: string;
};

/** The platform's loading indicator, in the text color of the frame that renders it. */
const Spinner = ({ style, 'aria-label': label }: SpinnerProps) => {
	// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unavailable in web workspace
	const color = StyleSheet.flatten(style)?.color;

	return <ActivityIndicator size='small' aria-label={label} color={color} />;
};

export default Spinner;
