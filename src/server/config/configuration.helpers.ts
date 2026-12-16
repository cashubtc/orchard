/* Core Dependencies */
import {readFileSync} from 'fs';
import {join} from 'path';

/**
 * Get the writable data directory setting (database, crypto key, temp files)
 * DATA_DIR takes precedence; DATABASE_DIR is the legacy name and still honored
 * @returns {string} Data directory as configured, relative to the working directory unless absolute
 */
export function getDataDir(): string {
	return process.env.DATA_DIR || process.env.DATABASE_DIR || 'data';
}

/**
 * Get the application directory setting (client bundle, protos, package.json)
 * @returns {string} Assets directory, defaulting to the working directory
 */
export function getAssetsDir(): string {
	return process.env.ASSETS_DIR || process.cwd();
}

/**
 * Get the application version from package.json in the assets directory
 * @returns {string} The package.json version
 */
export function getVersion(): string {
	return JSON.parse(readFileSync(join(getAssetsDir(), 'package.json'), 'utf8')).version;
}
