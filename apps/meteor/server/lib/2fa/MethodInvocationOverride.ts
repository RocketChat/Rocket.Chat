import { DDP } from 'meteor/ddp';
import { DDPCommon } from 'meteor/ddp-common';

class MethodInvocation extends DDPCommon.MethodInvocation {
	constructor(options: ConstructorParameters<typeof DDPCommon.MethodInvocation>[0]) {
		super(options);
		const currentInvocation = DDP._CurrentInvocation.get();

		if (currentInvocation) {
			this.twoFactorChecked = currentInvocation.twoFactorChecked;
		}
	}
}

DDPCommon.MethodInvocation = MethodInvocation;
