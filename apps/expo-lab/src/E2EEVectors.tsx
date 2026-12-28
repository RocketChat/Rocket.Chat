import * as e2ee from '@rocket.chat/ddp-client/e2ee';
import { useEffect, useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { getRandomValues, randomUUID, subtle } from 'react-native-quick-crypto';

import { checkSession } from '../../../packages/ddp-client/__vectors__/checkSession';
import { checkVectors, type VectorResult } from '../../../packages/ddp-client/__vectors__/checkVectors';

const crypto = { subtle, getRandomValues, randomUUID } as unknown as e2ee.CryptoProvider;
e2ee.setCrypto(crypto);

const MESSAGES = 50;

const timeMessages = async (): Promise<VectorResult> => {
	const key = await e2ee.Aes.generate();
	const message = await e2ee.Aes.encrypt(key, new TextEncoder().encode(JSON.stringify({ msg: 'a'.repeat(500) })));
	const start = Date.now();
	await Promise.all(Array.from({ length: MESSAGES }, () => e2ee.Aes.decrypt(key, message)));
	return { name: `decrypt ${MESSAGES} messages`, ms: Date.now() - start };
};

const run = async (): Promise<VectorResult[]> => {
	const results = [...(await checkSession(e2ee)), ...(await checkVectors(e2ee, crypto))];
	try {
		return [...results, await timeMessages()];
	} catch (error) {
		return [...results, { name: `decrypt ${MESSAGES} messages`, ms: 0, error: String(error) }];
	}
};

const describeResult = ({ name, ms, error }: VectorResult) => `${error ? 'FAIL' : 'ok'} ${name} (${ms} ms)${error ? `: ${error}` : ''}`;

export function E2EEVectors() {
	const [lines, setLines] = useState<string[]>(['running']);

	useEffect(() => {
		run().then(
			(results) => setLines(results.map(describeResult)),
			(error: unknown) => setLines([String(error)]),
		);
	}, []);

	return (
		<ScrollView contentContainerStyle={{ padding: 16, paddingTop: 64 }}>
			{lines.map((line) => (
				<Text key={line}>{line}</Text>
			))}
		</ScrollView>
	);
}
