/**
 * Benchmark: toPlainText(parse(input)) vs regex filterMarkdown
 *
 * Run with: node --import tsx --import ./loaders/pegjs-register.mjs benchmarks/toPlainText.bench.ts
 */

import { Bench, type Task } from 'tinybench';

import { parse, toPlainText } from '../src/index.js';
import type { Options, Root } from '../src/index.js';

// Inline the regex filter to avoid importing from apps/meteor
const inlineCodeRegex = /`([^`\r\n]+)`/gm;
const linkRegex = /\[([^\]]+)\]\((?:https?):\/\/[^\s]+\)/gm;
const pipedLinkRegex = /<(?:https?):\/\/[^|]+\|(.+?)>/gm;

// prettier-ignore
const headingRegex = new RegExp(String.raw`(^#{1,4}) (([\S\w\d-_/*.,\\][ \u00a0\u1680\u180e\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]?)+)`, 'gm');

function regexFilter(message: string): string {
	message = message.replace(/```/g, '');
	message = message.replace(inlineCodeRegex, (match: string) => match.substring(1, match.length - 2));
	message = message.replace(linkRegex, (_match: string, title: string) => title);
	message = message.replace(pipedLinkRegex, (_match: string, title: string) => title);
	message = message.replace(headingRegex, '$2');
	message = message.replace(/(^|>|[ >_~`])\*{1,2}([^*\r\n]+)\*{1,2}([<_~`]|\B|\b|$)/gm, '$1$2$3');
	message = message.replace(/(^|>|[ >*~`])_{1,2}([^_\r\n]+)_{1,2}([<*~`]|\B|\b|$)/gm, '$1$2$3');
	message = message.replace(/(^|>|[ >_*`])~{1,2}([^~\r\n]+)~{1,2}([<_*`]|\B|\b|$)/gm, '$1$2$3');
	message = message.replace(/(?:>){3}\n+([\s\S]*?)\n+(?:<){3}/g, '$1');
	message = message.replace(/^>(.*)$/gm, '$1');
	return message;
}

const fullOptions: Options = {
	colors: true,
	emoticons: true,
	katex: { dollarSyntax: true, parenthesisSyntax: true },
};

type Fixture = {
	name: string;
	input: string;
	options?: Options;
};

const fixtures: Fixture[] = [
	{ name: 'plain short', input: 'Hello world' },
	{
		name: 'plain medium',
		input: 'The quick brown fox jumps over the lazy dog. This is a typical message one might send in a chat application.',
	},
	{ name: 'bold+italic', input: '**bold** _italic_ ~~strike~~ normal text' },
	{ name: 'inline code', input: 'Use `console.log()` and `Array.map()` for debugging' },
	{
		name: 'code block',
		input: '```javascript\nconst x = 1;\nconsole.log(x);\nfunction foo() { return 42; }\n```',
	},
	{ name: 'link', input: '[Rocket.Chat](https://rocket.chat) is great' },
	{ name: 'heading+list', input: '# Title\n- item one\n- item two\n- item three' },
	{
		name: 'blockquote',
		input: '> This is a quoted message\n> with multiple lines\n> and more content',
	},
	{ name: 'emoji', input: 'Hello :smile: world :heart: :rocket:', options: fullOptions },
	{ name: 'mentions', input: 'Hey @admin check #general and @user1 about the deploy' },
	{
		name: 'complex real-world',
		input:
			'**Release Notes v7.0**\n- [x] Fix #12345\n- [ ] Update docs\n\n> Important: check https://docs.rocket.chat\n\ncc @admin @devlead #releases :rocket:',
		options: fullOptions,
	},
	{
		name: 'heavy formatting',
		input: '**bold** _italic_ ~~strike~~ `code` @user #channel :smile: https://example.com '.repeat(10).trim(),
		options: fullOptions,
	},
];

function formatResults(tasks: Task[]) {
	return tasks.map((task) => ({
		'Task': task.name,
		'ops/sec': Math.round(task.result?.hz ?? 0).toLocaleString(),
		'Avg (µs)': ((task.result?.mean ?? 0) * 1_000_000).toFixed(1),
		'P99 (µs)': ((task.result?.p99 ?? 0) * 1_000_000).toFixed(1),
		'Samples': task.result?.samples?.length ?? 0,
	}));
}

async function run() {
	console.log('='.repeat(72));
	console.log('  toPlainText vs regex filterMarkdown — Benchmark');
	console.log('='.repeat(72));
	console.log();

	// Pre-parse all fixtures so AST-only bench measures just the walker
	const preParseCache = new Map<string, Root>();
	for (const f of fixtures) {
		preParseCache.set(f.name, parse(f.input, f.options));
	}

	for (const fixture of fixtures) {
		const bench = new Bench({ time: 1000, warmupTime: 200 });
		const ast = preParseCache.get(fixture.name) ?? parse(fixture.input, fixture.options);

		bench.add('regex filterMarkdown', () => regexFilter(fixture.input));
		bench.add('toPlainText (AST only)', () => toPlainText(ast));
		bench.add('parse + toPlainText', () => toPlainText(parse(fixture.input, fixture.options)));

		await bench.run();

		console.log(`── ${fixture.name} ${'─'.repeat(Math.max(0, 56 - fixture.name.length))}`);
		console.table(formatResults(bench.tasks));

		const regexHz = bench.tasks[0]?.result?.hz ?? 1;
		const astOnlyHz = bench.tasks[1]?.result?.hz ?? 1;
		const fullHz = bench.tasks[2]?.result?.hz ?? 1;
		// prettier-ignore
		console.log(`  AST-only is ${(astOnlyHz / regexHz).toFixed(1)}x vs regex; parse+toPlainText is ${(fullHz / regexHz).toFixed(1)}x vs regex`);
		console.log();
	}

	console.log('='.repeat(72));
	console.log('  Done.');
	console.log('='.repeat(72));
}

run().catch((err) => {
	console.error(err);
	process.exit(1);
});
