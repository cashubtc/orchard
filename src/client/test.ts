import 'zone.js/testing';
import {provideZoneChangeDetection} from '@angular/core';
import {getTestBed, TestBed} from '@angular/core/testing';
import {BrowserTestingModule, platformBrowserTesting} from '@angular/platform-browser/testing';

import {provideLuxonDateAdapter} from '@angular/material-luxon-adapter';
import {MatIconTestingModule} from '@angular/material/icon/testing';
import {provideHttpClient, withXhr} from '@angular/common/http';
import {provideHttpClientTesting} from '@angular/common/http/testing';

// Set up global test config
(window as any).__config__ = {
	mode: {
		production: false,
		dev_auth_bypass: false,
		version: 'orchard/test',
	},
	api: {
		proxy: '',
		path: 'api',
	},
	bitcoin: {
		enabled: true,
	},
	lightning: {
		enabled: true,
	},
	taproot_assets: {
		enabled: false,
	},
	ark: {
		enabled: true,
		type: 'bark',
	},
	mint: {
		enabled: true,
		type: 'cdk',
		critical_path: '/v1/info',
		database_type: 'sqlite',
	},
	ai: {
		enabled: false,
	},
	constants: {
		epoch_start: 1521072000,
		taproot_group_keys: {
			usdt: '594ad28f56e02a3cbeef62166c92317fea911730392ea715ff756a398a8ffc4e',
		},
	},
};

// Initialize Angular testing environment
getTestBed().initTestEnvironment(BrowserTestingModule, platformBrowserTesting(), {teardown: {destroyAfterEach: true}});

// Global providers for all specs; zone change detection as main.ts bootstraps, and the fake icon registry stands in for the SVG icons the app registers at startup
beforeEach(() => {
	TestBed.configureTestingModule({
		imports: [MatIconTestingModule],
		providers: [provideZoneChangeDetection(), provideLuxonDateAdapter(), provideHttpClient(withXhr()), provideHttpClientTesting()],
	});
});
