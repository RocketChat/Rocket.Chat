import type { DDPCommon as InvocationTypes } from 'meteor/ddp-common';

declare module 'meteor/ddp' {
	namespace DDP {
		const _CurrentInvocation: {
			get(): InvocationTypes.MethodInvocation | null | undefined;
			withValue(invocation: InvocationTypes.MethodInvocation, func: () => Promise<any>): Promise<any>;
		};
	}
}
