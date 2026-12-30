/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Application Dependencies */
import {ConfigServiceStatus} from '@client/modules/config/classes/config-service-status.class';
/* Native Dependencies */
import {ServiceConfigConnection} from '@client/modules/service-config/classes/service-config-connection.class';
import {OrcServiceConfigModule} from '@client/modules/service-config/service-config.module';
/* Local Dependencies */
import {ServiceConfigConnectionCardComponent} from './service-config-connection-card.component';
/* Shared Dependencies */
import {ServiceKind, ServiceSource, type OrchardServiceConnection, type OrchardServiceStatus} from '@shared/generated.types';

describe('ServiceConfigConnectionCardComponent', () => {
	let component: ServiceConfigConnectionCardComponent;
	let fixture: ComponentFixture<ServiceConfigConnectionCardComponent>;

	const status_on: OrchardServiceStatus = {
		service: ServiceKind.Lightning,
		enabled: true,
		type: 'lnd',
		source: ServiceSource.Environment,
		error: null,
	};
	const status_off: OrchardServiceStatus = {...status_on, enabled: false, type: null, source: ServiceSource.Orchard};
	const connection: OrchardServiceConnection = {
		service: ServiceKind.Lightning,
		source: ServiceSource.Orchard,
		enabled: true,
		fields: [
			{name: 'type', value: 'cln', hidden: false},
			{name: 'host', value: 'cln.internal', hidden: false},
			{name: 'port', value: '9736', hidden: false},
		],
	};

	/** Text of the first element with this class; null when the card has none. */
	function textOf(class_name: string): string | null {
		return fixture.nativeElement.querySelector(`.${class_name}`)?.textContent.trim() ?? null;
	}

	/** Shows the card for a status and, for an admin, its connection. */
	function show(status: OrchardServiceStatus, admin_connection: OrchardServiceConnection | null = null): void {
		fixture.componentRef.setInput('status', new ConfigServiceStatus(status));
		fixture.componentRef.setInput('connection', admin_connection && new ServiceConfigConnection(admin_connection));
		fixture.detectChanges();
	}

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcServiceConfigModule],
		}).compileComponents();

		fixture = TestBed.createComponent(ServiceConfigConnectionCardComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('device_type', 'desktop');
		show(status_on);
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('shows only the owner of a service that is on', () => {
		show(status_on, connection);
		expect(textOf('connection-name')).toBe('LND');
		expect(textOf('connection-address')).toBe('cln.internal:9736');
		expect(textOf('connection-status')).toBe('From env');
	});

	it('shows a service that is off, named by its stored type', () => {
		show(status_off, connection);
		expect(textOf('connection-name')).toBe('Core Lightning');
		expect(textOf('connection-address')).toBe('cln.internal:9736');
		expect(textOf('connection-status')).toBe('Off · Saved in Orchard');
	});

	it('shows the error of a service that is held off in place of its address', () => {
		show({...status_off, error: 'Stored macaroon cannot be decrypted — enter it again'}, connection);
		expect(textOf('connection-address')).toBe('Stored macaroon cannot be decrypted — enter it again');
		expect(textOf('connection-status')).toBe('Not running · Saved in Orchard');
	});

	it('shows an unreadable stored connection as not running, without an owner', () => {
		show({...status_off, source: ServiceSource.None, error: 'Stored lightning connection unavailable'});
		expect(textOf('connection-address')).toBe('Stored lightning connection unavailable');
		expect(textOf('connection-status')).toBe('Not running');
	});

	it('shows only the types to choose from when not configured', () => {
		show({...status_off, source: ServiceSource.None});
		expect(textOf('connection-details')).toBe('LND or Core Lightning');
		expect(textOf('connection-status')).toBeNull();
	});

	it('goes without an address when there is no connection', () => {
		expect(textOf('connection-name')).toBe('LND');
		expect(textOf('connection-address')).toBeNull();
		show(status_off);
		expect(textOf('connection-name')).toBe('Lightning');
		expect(textOf('connection-status')).toBe('Off · Saved in Orchard');
	});

	it('goes without a port when only the host is set', () => {
		show(status_on, {...connection, fields: [{name: 'host', value: 'cln.internal', hidden: false}]});
		expect(textOf('connection-address')).toBe('cln.internal');
	});
});
