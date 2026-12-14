import { Stack, Text } from '@rocket.chat/fuselage';
import type { ReactNode, Ref } from 'react';

export type PasskeysSectionProps = {
	description: ReactNode;
	notice?: ReactNode;
	children: ReactNode;
	ref?: Ref<HTMLDivElement>;
};

/** The body of the passkeys page: what passkeys are, a notice when there is one, then the user's passkeys. */
const PasskeysSection = ({ description, notice, children, ref }: PasskeysSectionProps) => (
	<Stack ref={ref} gap='x16'>
		<Text is='p' fontScale='p2' color='hint'>
			{description}
		</Text>
		{notice}
		{children}
	</Stack>
);

export default PasskeysSection;
