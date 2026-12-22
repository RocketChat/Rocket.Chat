import type { Method, PathPattern } from '@rocket.chat/rest-typings';
import { useEndpoint } from '@rocket.chat/ui-contexts';

import type { ActionInputBaseProps } from './ActionInputBase';
import ActionInputBase from './ActionInputBase';

export type EndpointActionInputProps = Omit<ActionInputBaseProps, 'onAction' | 'value'> & {
	value: {
		method: Method;
		path: PathPattern;
	};
};

function EndpointActionInput({ value, ...rest }: EndpointActionInputProps) {
	const callEndpoint = useEndpoint(value.method, value.path);
	return <ActionInputBase onAction={() => callEndpoint({} as never)} {...rest} />;
}

export default EndpointActionInput;
