import path from 'path';
import { execSync } from 'child_process';
import fs from 'fs';

import ts from 'typescript';
import UglifyJS from 'uglify-js';

const packagePath = path.join(path.resolve('.'), 'packages', 'rocketchat-livechat');
const assets = path.join(packagePath, 'assets');
const widget = ts.transpileModule(fs.readFileSync(path.join(assets, 'rocket-livechat.ts'), 'utf8'), {
	compilerOptions: { target: ts.ScriptTarget.ES5, module: ts.ModuleKind.None },
}).outputText;
const vendor = fs.readFileSync(path.join(assets, 'vendor', 'event-emitter.js'), 'utf8');
fs.writeFileSync(path.join(assets, 'rocketchat-livechat.min.js'), UglifyJS.minify([vendor, widget], { fromString: true }).code);

const pluginPath = path.join(packagePath, 'plugin');

const options = {
	env: process.env,
};

if (process.platform === 'win32') {
	execSync(`${pluginPath}/build.bat`, options);
} else {
	execSync(`sh ${pluginPath}/build.sh`, options);
}
