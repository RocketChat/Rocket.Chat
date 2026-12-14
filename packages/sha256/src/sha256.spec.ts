import { SHA256 } from './sha256.js';

it.each([
	['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
	['meteor', '647d177cca8601046a3cb39e12f55bec5790bfcbc42199dd5fcf063200fac1d0'],
	['rocket.chat', '515ea73d42a1c74f96b9016051e47002791cde4cdb856d56be9b53ec45b0f3ad'],
	['héllo', '3c48591d8d098a4538f5e013dfcf406e948eac4d3277b10bf614e295d6068179'],
	['日本語', '77710aedc74ecfa33685e33a6c7df5cc83004da1bdcef7fb280f5c2b2e97e0a5'],
	['😀', 'f0443a342c5ef54783a111b51ba56c938e474c32324d90c3a60c9c8e3a37e2d9'],
	['😀 rocket', 'a00f40fa0a32a3aba612502cfc757b5bd1e8aa8e2d560ab5d8fa30af3d265639'],
	['🏳️‍🌈', 'd79edc6529e4114d5bb4a05211d5928437ffae5a8c78007fd96967d73b4ee178'],
	[`${'a'.repeat(52)}😀`, '32fa7443ec1daec1dbf75bf887f9ed4ffe44c5a6d12569d3e9ab526f18d4e0d6'],
	[`${'a'.repeat(54)}😀`, 'a7b7a46fc0148763faa3b52a7ac6017d5fe716edc3b212758e3571591a619e3e'],
	[`${'a'.repeat(60)}😀`, '67e03c55efc65f838f052db2bc528e05f2c32585763a4f73383b9389c27c8cbf'],
])(`should hash %p as %p`, (input, expected) => {
	expect(SHA256(input)).toEqual(expected);
});
