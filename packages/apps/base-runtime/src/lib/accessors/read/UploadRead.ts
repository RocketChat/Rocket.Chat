import type { IUploadRead } from '@rocket.chat/apps-engine/definition/accessors';
import type { IUpload } from '@rocket.chat/apps-engine/definition/uploads';

import type { HostClient } from '../../host';

export class UploadRead implements IUploadRead {
	constructor(private readonly host: HostClient) {}

	public getById(id: string): Promise<IUpload> {
		return this.host.request('upload.getById', { id });
	}

	public getBuffer(upload: IUpload): Promise<Buffer> {
		return this.host.request('upload.getBuffer', { upload });
	}

	public async getBufferById(id: string): Promise<Buffer> {
		const upload = await this.host.request('upload.getById', { id });

		return this.host.request('upload.getBuffer', { upload });
	}
}
