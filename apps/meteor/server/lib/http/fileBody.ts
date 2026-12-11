import { createReadStream } from 'node:fs';
import type { ServerResponse } from 'node:http';
import { ReadableStream } from 'node:stream/web';

/**
 * A file as a response body. The file is closed once the response is over, even when the client had already gone
 * before the body was first read. `onError` is told of a file that cannot be read.
 */
export const fileBody = (file: string, outgoing: ServerResponse, onError: (err: unknown) => void): ReadableStream<Uint8Array> => {
	const stream = createReadStream(file).on('error', onError);
	const close = () => stream.destroy();
	outgoing.once('close', close);
	if (outgoing.destroyed) {
		close();
	}

	return ReadableStream.from(
		(async function* (): AsyncGenerator<Uint8Array> {
			try {
				yield* stream.iterator({ destroyOnReturn: false });
			} catch (err) {
				// A file closed under the reader because the client went is the end of the body, not a failure.
				if (!outgoing.destroyed) {
					throw err;
				}
			} finally {
				outgoing.off('close', close);
				close();
			}
		})(),
	);
};
