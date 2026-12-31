import type { IUpload } from '../uploads';
import type { IUploadDescriptor } from '../uploads/IUploadDescriptor';

export interface IVisitorUploadReceipt {
	uploadId: string;
	messageId: string;
}

export interface IVisitorUploadDescriptor extends Pick<IUploadDescriptor, 'filename' | 'room'> {
	visitorToken: string;
	caption: string;
}

export interface IUploadCreator {
	/**
	 * Post one visitor file message. Use an empty caption for a file alone.
	 * Requires upload.write and message.read. A rejection may follow insertion;
	 * never retry automatically or fall back to uploadBuffer.
	 */
	uploadVisitorBuffer?(buffer: Buffer, descriptor: IVisitorUploadDescriptor): Promise<IVisitorUploadReceipt>;

	/**
	 * Create an upload to a room
	 *
	 * @param buffer A Buffer with the file's content (See [here](https://nodejs.org/api/buffer.html)
	 * @param descriptor The metadata about the upload
	 */
	uploadBuffer(buffer: Buffer, descriptor: IUploadDescriptor): Promise<IUpload>;
}
