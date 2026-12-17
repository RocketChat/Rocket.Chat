import { isE2EEMessage } from '@rocket.chat/core-typings';
import type { IMessage } from '@rocket.chat/core-typings';
import type { Root } from '@rocket.chat/message-parser';
import { parse as peggyParse } from '@rocket.chat/message-parser';

import { getMessageMaxParseLength } from '../../../../lib/getMessageMaxParseLength';

const ASYNC_THRESHOLD = 4096;

type ParserConfig = {
	colors?: boolean;
	emoticons?: boolean;
	customDomains?: string[];
	katex?: {
		dollarSyntax: boolean;
		parenthesisSyntax: boolean;
	};
};

let napiParseSync: ((input: string, config?: ParserConfig) => Root) | undefined;
let napiParseAsync: ((input: string, config?: ParserConfig) => Promise<Root>) | undefined;

if (process.env.EXPERIMENTAL_NAPI_PARSER === 'true') {
	try {
		const napi: {
			parse: (input: string, config?: ParserConfig) => Root;
			parseFlat: (input: string, config?: ParserConfig) => Buffer;
			parseFlatAsync: (input: string, config?: ParserConfig) => Promise<Buffer>;
		} = require('@rocket.chat/message-parser-napi');
		const { decode }: { decode: (buf: Buffer, input: string) => Root } = require('@rocket.chat/message-parser-napi/decode');

		napiParseSync = (input: string, config?: ParserConfig) => napi.parse(input, config);
		napiParseAsync = async (input: string, config?: ParserConfig) => {
			const buf = await napi.parseFlatAsync(input, config);
			return decode(buf, input);
		};

		console.info('Using experimental N-API message parser (sync + async paths)');
	} catch (e) {
		console.warn('EXPERIMENTAL_NAPI_PARSER enabled but native addon failed to load, falling back to Peggy', e);
	}
}

const parseSync = napiParseSync ?? peggyParse;
const parseAsync = napiParseAsync;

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
					parseAsync && message.msg.length > ASYNC_THRESHOLD ? await parseAsync(message.msg, config) : parseSync(message.msg, config);
			}

			if (message.attachments?.[0]?.description) {
				const desc = message.attachments[0].description;
				message.attachments[0].descriptionMd =
					parseAsync && desc.length > ASYNC_THRESHOLD ? await parseAsync(desc, config) : parseSync(desc, config);
			}
		} catch (e) {
			console.error(e); // errors logged while the parser is at experimental stage
		}

		return message;
	}
}
