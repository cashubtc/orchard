/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Application Dependencies */
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashSeed} from '@client/modules/ecash/classes/ecash-seed.class';
import {EcashWalletIntent} from '@client/modules/ecash/modules/ecash-general/types/ecash-general.types';
/* Native Dependencies */
import {OrcIndexSubsectionDashboardModule} from '@client/modules/index/modules/index-subsection-dashboard/index-subsection-dashboard.module';
/* Local Dependencies */
import {IndexSubsectionDashboardEcashEnabledComponent} from './index-subsection-dashboard-ecash-enabled.component';

describe('IndexSubsectionDashboardEcashEnabledComponent', () => {
	let component: IndexSubsectionDashboardEcashEnabledComponent;
	let fixture: ComponentFixture<IndexSubsectionDashboardEcashEnabledComponent>;
	let opened: EcashWalletIntent[];

	const balances = [
		new EcashBalance({mint_id: 'orchard', unit: 'sat', balance: 2100}),
		new EcashBalance({mint_id: 'orchard', unit: 'usd', balance: 500}),
	];
	const orchard = new EcashMint({
		id: 'orchard',
		urls: ['https://mint.orchard.example'],
		is_orchard: true,
		created_at: 0,
		info: {
			name: 'Orchard Mint',
			nuts: {nut4: {disabled: false, methods: [{method: 'bolt11', unit: 'sat'}]}, nut5: {disabled: false, methods: []}},
		},
	});

	const button = (text: string): HTMLButtonElement =>
		Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button')).find((candidate) =>
			candidate.textContent?.includes(text),
		)!;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcIndexSubsectionDashboardModule],
		}).compileComponents();

		fixture = TestBed.createComponent(IndexSubsectionDashboardEcashEnabledComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('balances', balances);
		fixture.componentRef.setInput('mints', [orchard]);
		opened = [];
		component.open.subscribe((intent) => opened.push(intent));
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('opens the wallet page on send or receive, in the unit the balance shows', () => {
		button('Send').click();
		component.selected.set('usd');
		fixture.detectChanges();
		button('Receive').click();
		expect(opened).toEqual([
			{open: 'send', unit: 'sat'},
			{open: 'receive', unit: 'usd'},
		]);
	});

	it('offers issuing only to an admin with the Orchard mint, opening the wallet page on it', () => {
		expect(button('Issue')).toBeUndefined();

		fixture.componentRef.setInput('is_admin', true);
		fixture.detectChanges();
		button('Issue').click();
		expect(opened).toEqual([{open: 'issue', unit: 'sat'}]);
	});

	it('shows the balance once its balances are in, holding sending until the mints are too', () => {
		const chips = (): HTMLElement | null => fixture.nativeElement.querySelector('orc-cashu-unit-chips');
		fixture.componentRef.setInput('loading_mints', true);
		fixture.detectChanges();
		expect(chips()).not.toBeNull();
		expect(button('Send').disabled).toBeTrue();

		fixture.componentRef.setInput('loading_balances', true);
		fixture.detectChanges();
		expect(chips()).toBeNull();
	});

	it('reminds to back up a wallet holding ecash once the seed is in, opening the wallet page on the backup', () => {
		const chip = (): HTMLElement | null => fixture.nativeElement.querySelector('[data-testid="ecash-general-balance-backup"]');
		fixture.componentRef.setInput('loading_seed', true);
		fixture.detectChanges();
		expect(chip()).toBeNull();

		fixture.componentRef.setInput('loading_seed', false);
		fixture.componentRef.setInput('seed', new EcashSeed({created_at: 0, backed_up_at: null}));
		fixture.detectChanges();
		chip()!.click();
		expect(opened).toEqual([{open: 'backup', unit: 'sat'}]);

		fixture.componentRef.setInput('seed', new EcashSeed({created_at: 0, backed_up_at: 1}));
		fixture.detectChanges();
		expect(chip()).toBeNull();
	});
});
