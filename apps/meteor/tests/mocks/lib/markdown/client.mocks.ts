import { mock } from 'node:test';

mock.module('@rocket.chat/random', {
	exports: {
		Random: {
			id() {
				return Math.random().toString().replace('0.', 'A');
			},
		},
	},
});
