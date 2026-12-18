/* Core Dependencies */
import {NestFactory} from '@nestjs/core';
import {ConfigService} from '@nestjs/config';
import {Logger, ConsoleLogger, type LogLevel} from '@nestjs/common';
import compression from 'compression';
/* Vendor Dependencies */
import * as express from 'express';
/* Application */
import {AppModule} from './app.module.js';
import {securityHeaders, indexHtml} from './modules/middleware/index.js';

const log_levels: Record<string, LogLevel[]> = {
	verbose: ['log', 'fatal', 'error', 'warn', 'debug', 'verbose'],
	debug: ['log', 'fatal', 'error', 'warn', 'debug'],
	info: ['log', 'fatal', 'error', 'warn'],
	warn: ['fatal', 'error', 'warn'],
	error: ['fatal', 'error'],
	fatal: ['fatal'],
};

async function bootstrap() {
	const app = await NestFactory.create(AppModule);
	const configService = app.get(ConfigService);
	const loglevel = configService.get<string>('server.log') || 'info';
	app.useLogger(
		new ConsoleLogger('OrchardApplication', {
			logLevels: log_levels[loglevel],
			timestamp: loglevel === 'verbose' || loglevel === 'debug' ? true : false,
		}),
	);
	const logger = new Logger('OrchardApplication');
	const is_production = configService.get<boolean>('mode.production') ?? false;
	app.use(securityHeaders(is_production));
	if (is_production) {
		app.getHttpAdapter().get('/config.json', (_req: express.Request, res: express.Response) =>
			res.sendFile('config.json', {root: configService.get<string>('server.data_dir')}),
		);
		app.use(indexHtml(configService.get<string>('server.assets_dir')));
	}
	app.getHttpAdapter().getInstance().disable('x-powered-by');
	const compression_enabled = configService.get<boolean>('server.compression');
	if (compression_enabled) app.use(compression());
	app.use(express.json({limit: '10mb', inflate: false}));
	app.use(express.urlencoded({limit: '10mb', extended: true, inflate: false}));
	const port = configService.get<number>('server.port');
	const path = configService.get<string>('server.path');
	const host = configService.get<string>('server.host');
	const version = configService.get<string>('mode.version');
	app.setGlobalPrefix(path);
	await app.listen(port, host);
	const dev_auth_bypass = configService.get<boolean>('mode.dev_auth_bypass');
	if (dev_auth_bypass) logger.warn('DEV_AUTH_BYPASS is enabled — all unauthenticated requests get admin access');
	logger.log(`Application version ${version}`);
	logger.log(`Application is running on: ${host}:${port}`);
}

bootstrap();
