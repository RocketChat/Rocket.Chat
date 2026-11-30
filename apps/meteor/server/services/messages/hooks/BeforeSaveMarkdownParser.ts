import { isE2EEMessage } from '@rocket.chat/core-typings';
import type { IMessage } from '@rocket.chat/core-typings';
import type { Root } from '@rocket.chat/message-parser';
import { parse as peggyParse } from '@rocket.chat/message-parser';

import { getMessageMaxParseLength } from '../../../../lib/getMessageMaxParseLength';

const ASYNC_THRESHOLD = 4096;

let napiParseSync: ((input: string) => Root) | undefined;
let napiParseAsync: ((input: string) => Promise<Root>) | undefined;

if (process.env.EXPERIMENTAL_NAPI_PARSER === 'true') {
	try {
		// eslint-disable-next-line @typescript-eslint/no-require-imports
		const napi: {
			parse: (input: string) => Root;
			parseFlat: (input: string) => Buffer;
			parseFlatAsync: (input: string) => Promise<Buffer>;
		} = require('@rocket.chat/message-parser-napi');
		// eslint-disable-next-line @typescript-eslint/no-require-imports
		const { decode }: { decode: (buf: Buffer, input: string) => Root } = require('@rocket.chat/message-parser-napi/decode');

		napiParseSync = (input: string) => napi.parse(input);
		napiParseAsync = async (input: string) => {
			const buf = await napi.parseFlatAsync(input);
			return decode(buf, input);
		};

		console.info('Using experimental N-API message parser (sync + async paths)');
	} catch (e) {
		console.warn('EXPERIMENTAL_NAPI_PARSER enabled but native addon failed to load, falling back to Peggy', e);
	}
}

const parseSync = napiParseSync ?? peggyParse;
const parseAsync = napiParseAsync;

type ParserConfig = {
	colors?: boolean;
	emoticons?: boolean;
	customDomains?: string[];
	katex?: {
		dollarSyntax: boolean;
		parenthesisSyntax: boolean;
	};
};

export class BeforeSaveMarkdownParser {
	constructor(private enabled: boolean = true) {
		// no op
	}

	async parseMarkdown({ message, config }: { message: IMessage; config: ParserConfig }): Promise<IMessage> {
		if (!this.enabled) {
			return message;
		}

		if (isE2EEMessage(message)) {
			return message;
		}

		const messageMaxParseLength = getMessageMaxParseLength();
		if (messageMaxParseLength > 0 && message.msg && message.msg.length > messageMaxParseLength) {
			delete message.md;
			return message;
		}

		try {
			if (message.msg) {
				message.md =
					parseAsync && message.msg.length > ASYNC_THRESHOLD
						? await parseAsync(message.msg)
						: parseSync(message.msg, config);
			}

			if (message.attachments?.[0]?.description) {
				const desc = message.attachments[0].description;
				message.attachments[0].descriptionMd =
					parseAsync && desc.length > ASYNC_THRESHOLD ? await parseAsync(desc) : parseSync(desc, config);
			}
		} catch (e) {
			console.error(e); // errors logged while the parser is at experimental stage
		}

		return message;
	}
}
