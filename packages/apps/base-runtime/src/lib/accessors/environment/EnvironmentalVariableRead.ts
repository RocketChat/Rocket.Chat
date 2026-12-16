import type { IEnvironmentalVariableRead } from '@rocket.chat/apps-engine/definition/accessors';

import type { HostClient } from '../../host';

export class EnvironmentalVariableRead implements IEnvironmentalVariableRead {
	constructor(private readonly host: HostClient) {}

	public getValueByName(envVarName: string): Promise<string> {
		return this.host.request('environmentalVariable.getValueByName', { envVarName }) as Promise<string>;
	}

	public isReadable(envVarName: string): Promise<boolean> {
		return this.host.request('environmentalVariable.isReadable', { envVarName }) as Promise<boolean>;
	}

	public isSet(envVarName: string): Promise<boolean> {
		return this.host.request('environmentalVariable.isSet', { envVarName }) as Promise<boolean>;
	}
}
