/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Application Dependencies */
import {MintReserves} from '@client/modules/mint/classes/mint-reserves.class';
/* Native Dependencies */
import {OrcEcashSubsectionWalletModule} from '@client/modules/ecash/modules/ecash-subsection-wallet/ecash-subsection-wallet.module';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashMintStatus} from '@client/modules/ecash/classes/ecash-mint-status.class';
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
/* Local Dependencies */
import {EcashSubsectionWalletMintsComponent} from './ecash-subsection-wallet-mints.component';

describe('EcashSubsectionWalletMintsComponent', () => {
	let component: EcashSubsectionWalletMintsComponent;
	let fixture: ComponentFixture<EcashSubsectionWalletMintsComponent>;

	const mint = (id: string, name: string | null, url: string, is_orchard: boolean, created_at: number) =>
		new EcashMint({
			id,
			urls: [url],
			is_orchard,
			created_at,
			info: {name, nuts: {nut4: {disabled: false, methods: [{method: 'bolt11', unit: 'sat'}]}, nut5: {disabled: false, methods: []}}},
		});
	const mints = [
		mint('cedar', 'Cedar Community Mint', 'https://cedar.example', false, 1),
		mint('orchard', null, 'https://mint.orchard.example', true, 2),
	];

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcEcashSubsectionWalletModule],
		}).compileComponents();

		fixture = TestBed.createComponent(EcashSubsectionWalletMintsComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('mints', mints);
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('lists the Orchard mint first, then the rest in the order they were added', () => {
		expect(component.rows().map((row) => row.mint.id)).toEqual(['orchard', 'cedar']);
	});

	it('shows each mint checking until statuses load, then online or unreachable with the reason', () => {
		fixture.componentRef.setInput('loading_statuses', true);
		expect(component.rows().map((row) => row.status.text)).toEqual(['Checking', 'Checking']);

		fixture.componentRef.setInput('loading_statuses', false);
		fixture.componentRef.setInput('statuses', [
			new EcashMintStatus({mint_id: 'orchard', online: true, latency_ms: 12, error: null, checked_at: 0}),
			new EcashMintStatus({mint_id: 'cedar', online: false, latency_ms: null, error: 'connection refused', checked_at: 0}),
		]);
		expect(component.rows().map((row) => row.status)).toEqual([
			{state: 'active', text: 'Online · 12 ms', error: null},
			{state: 'inactive', text: 'Unreachable', error: 'connection refused'},
		]);
	});

	it('hands each mint its own balances', () => {
		const orchard_balance = new EcashBalance({mint_id: 'orchard', unit: 'sat', balance: 2100});
		const cedar_balance = new EcashBalance({mint_id: 'cedar', unit: 'sat', balance: 0});
		fixture.componentRef.setInput('balances', [orchard_balance, cedar_balance]);
		expect(component.rows().map((row) => row.balances)).toEqual([[orchard_balance], [cedar_balance]]);
	});

	it('shows a placeholder card until the mints load', () => {
		fixture.componentRef.setInput('loading', true);
		fixture.detectChanges();
		expect(fixture.nativeElement.querySelector('.orc-animation-shimmer-high')).not.toBeNull();
		expect(fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-mint')).toBeNull();
	});

	it('hands the add mint action up', () => {
		let added = false;
		component.add.subscribe(() => (added = true));
		fixture.nativeElement.querySelector('.ecash-mints-add button').click();
		expect(added).toBeTrue();
	});

	it('hands up the mint whose options were asked for', () => {
		const viewed = jasmine.createSpy('view');
		component.view.subscribe(viewed);
		fixture.nativeElement.querySelectorAll('orc-ecash-subsection-wallet-mint button[aria-label="Mint options"]')[1].click();
		expect(viewed).toHaveBeenCalledOnceWith(mints[0]);
	});

	it('moves focus to Add mint when the mint it was on leaves the list', () => {
		(document.activeElement as HTMLElement | null)?.blur();
		fixture.componentRef.setInput('mints', [mints[1]]);
		fixture.detectChanges();
		expect(document.activeElement?.textContent).toContain('Add mint');
	});

	it('hands reserves only to the Orchard mint', () => {
		const reserves = new MintReserves({liabilities: [], sources: [], reserves: 1000, partial: false});
		fixture.componentRef.setInput('reserves', reserves);
		expect(component.rows().map((row) => row.reserves)).toEqual([reserves, null]);
	});
});
