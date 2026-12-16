/* Core Dependencies */
import {expect} from '@jest/globals';
import {mkdtempSync, rmSync, writeFileSync} from 'fs';
import {join} from 'path';
import {tmpdir} from 'os';
/* Local Dependencies */
import {getDataDir, getAssetsDir, getVersion} from './configuration.helpers.js';

describe('Configuration Helpers', () => {
	const original_env = {...process.env};

	beforeEach(() => {
		process.env = {...original_env};
		delete process.env.DATA_DIR;
		delete process.env.DATABASE_DIR;
		delete process.env.ASSETS_DIR;
	});

	afterEach(() => {
		process.env = original_env;
	});

	describe('getDataDir', () => {
		it('should default to data', () => {
			expect(getDataDir()).toBe('data');
		});

		it('should fall back to the legacy DATABASE_DIR', () => {
			process.env.DATABASE_DIR = '/legacy/path';
			expect(getDataDir()).toBe('/legacy/path');
		});

		it('should prefer DATA_DIR over DATABASE_DIR', () => {
			process.env.DATA_DIR = '/data/path';
			process.env.DATABASE_DIR = '/legacy/path';
			expect(getDataDir()).toBe('/data/path');
		});
	});

	describe('getAssetsDir', () => {
		it('should default to the working directory', () => {
			expect(getAssetsDir()).toBe(process.cwd());
		});

		it('should use ASSETS_DIR when set', () => {
			process.env.ASSETS_DIR = '/assets/path';
			expect(getAssetsDir()).toBe('/assets/path');
		});
	});

	describe('getVersion', () => {
		let assets_dir: string;

		beforeEach(() => {
			assets_dir = mkdtempSync(join(tmpdir(), 'orchard-version-'));
			process.env.ASSETS_DIR = assets_dir;
		});

		afterEach(() => {
			rmSync(assets_dir, {recursive: true, force: true});
		});

		it('should read the version from package.json in the assets directory', () => {
			writeFileSync(join(assets_dir, 'package.json'), JSON.stringify({name: 'orchard', version: '9.9.9'}));
			expect(getVersion()).toBe('9.9.9');
		});

		it('should throw when the assets directory has no package.json', () => {
			expect(() => getVersion()).toThrow(/ENOENT/);
		});
	});
});
