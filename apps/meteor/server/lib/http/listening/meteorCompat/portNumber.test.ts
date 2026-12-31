import { describe, it } from 'node:test';

import { expect } from 'chai';

import { parseListenOptions } from '../listenOptions';
import { portNumber } from './portNumber';

// The expectations are what Meteor's webapp 2.3.0 does with the same `PORT`; Node rejects at listen what is not a port.
describe('portNumber', () => {
	it('reads PORT as any JavaScript number', () => {
		expect(portNumber('3000')).to.equal(3000);
		expect(portNumber(' 3000 ')).to.equal(3000);
		expect(portNumber('0x10')).to.equal(16);
		expect(portNumber('0o17')).to.equal(15);
		expect(portNumber('1e3')).to.equal(1000);
		expect(portNumber('3000.5')).to.equal(3000.5);
		expect(portNumber('70000')).to.equal(70000);
		expect(portNumber('-1')).to.equal(-1);
		expect(portNumber(' ')).to.equal(0);
		expect(portNumber('Infinity')).to.equal(Infinity);
	});

	it('gives NaN for what is not a number', () => {
		expect(portNumber('abc')).to.be.NaN;
		expect(portNumber('3000abc')).to.be.NaN;
	});

	it('makes the server listen on that number', () => {
		expect(parseListenOptions({ PORT: '0x10' })).to.deep.equal({ port: 16, host: '0.0.0.0' });
		expect(parseListenOptions({ PORT: ' 3000 ' })).to.deep.equal({ port: 3000, host: '0.0.0.0' });
		expect(parseListenOptions({ PORT: '3000.5' })).to.deep.equal({ port: 3000.5, host: '0.0.0.0' });
	});
});
