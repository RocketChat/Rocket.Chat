import type { PathPattern, Method } from '@rocket.chat/rest-typings';
import type { TranslationKey } from '@rocket.chat/ui-contexts';

import EndpointActionInput from './EndpointActionInput';
import type { SettingInputProps } from './types';

export type ActionSettingInputProps = SettingInputProps & {
	value: { method: Method; path: PathPattern };
	actionText: TranslationKey;
	sectionChanged: boolean;
};

function ActionSettingInput({ value, ...rest }: ActionSettingInputProps) {
	return <EndpointActionInput endpoint={value} {...rest} />;
}

export default ActionSettingInput;
