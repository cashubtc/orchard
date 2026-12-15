/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Application Dependencies */
import {BitcoinOraclePrice} from '@client/modules/bitcoin/classes/bitcoin-oracle-price.class';
/* Native Dependencies */
import {OrcEcashGeneralModule} from '@client/modules/ecash/modules/ecash-general/ecash-general.module';
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
/* Local Dependencies */
import {EcashGeneralBalanceComponent} from './ecash-general-balance.component';

describe('EcashGeneralBalanceComponent', () => {
	let component: EcashGeneralBalanceComponent;
	let fixture: ComponentFixture<EcashGeneralBalanceComponent>;

	const balance = (mint_id: string, unit: string, amount: number) => new EcashBalance({mint_id, unit, balance: amount});
	const mint = (id: string, name: string, units: string[]) =>
		new EcashMint({
			id,
			urls: [`https://${id}.example`],
			is_orchard: false,
			created_at: 0,
			info: {
				name,
				nuts: {
					nut4: {disabled: false, methods: units.map((unit) => ({method: 'bolt11', unit}))},
					nut5: {disabled: false, methods: []},
				},
			},
		});

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcEcashGeneralModule],
		}).compileComponents();

		fixture = TestBed.createComponent(EcashGeneralBalanceComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('balances', []);
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('offers sat alone, with no balance, when the wallet has no mints', () => {
		expect(component.chips()).toEqual([{unit: 'sat', amount: 0}]);
		expect(component.selection()).toEqual(jasmine.objectContaining({unit: 'sat', amount: 0, caption: 'No balance on any mint'}));
		expect(fixture.nativeElement.textContent).toContain('No balance on any mint');
		expect(fixture.nativeElement.querySelector('orc-cashu-unit-chips')).toBeNull();
	});

	it('offers sat alone, with no chips, while the mints hold nothing', () => {
		fixture.componentRef.setInput('mints', [mint('mint-1', 'Cedar', ['usd', 'msat', 'sat'])]);
		fixture.componentRef.setInput('balances', [balance('mint-1', 'usd', 0)]);
		fixture.detectChanges();
		expect(component.chips()).toEqual([{unit: 'sat', amount: 0}]);
		expect(fixture.nativeElement.querySelector('orc-cashu-unit-chips')).toBeNull();
	});

	it('offers only the units the wallet holds, summed across mints and bitcoin first', () => {
		fixture.componentRef.setInput('mints', [mint('mint-1', 'Cedar', ['usd', 'sat']), mint('mint-2', 'Elm', ['sat', 'eur'])]);
		fixture.componentRef.setInput('balances', [
			balance('mint-1', 'usd', 299),
			balance('mint-1', 'sat', 1000),
			balance('mint-2', 'sat', 500),
			balance('mint-2', 'eur', 0),
		]);
		expect(component.chips()).toEqual([
			{unit: 'sat', amount: 1500},
			{unit: 'usd', amount: 299},
		]);
		fixture.detectChanges();
		expect(fixture.nativeElement.textContent).toContain('Across 2 mints');
		expect(fixture.nativeElement.querySelector('orc-cashu-unit-chips')).not.toBeNull();
	});

	it('shows no chips while the wallet holds a single unit', () => {
		fixture.componentRef.setInput('mints', [mint('mint-1', 'Cedar', ['sat', 'usd'])]);
		fixture.componentRef.setInput('balances', [balance('mint-1', 'sat', 1000)]);
		fixture.detectChanges();
		expect(fixture.nativeElement.querySelector('orc-cashu-unit-chips')).toBeNull();
	});

	it('asks for the picked chip, and shows the selected one naming the one mint that holds it', () => {
		const picked = jasmine.createSpy('select');
		component.select.subscribe(picked);
		fixture.componentRef.setInput('mints', [mint('mint-1', 'Cedar', ['sat', 'usd'])]);
		fixture.componentRef.setInput('balances', [balance('mint-1', 'sat', 1000), balance('mint-1', 'usd', 450)]);
		fixture.detectChanges();
		fixture.nativeElement.querySelectorAll('.cashu-unit-chip')[1].click();
		expect(picked).toHaveBeenCalledWith('usd');

		fixture.componentRef.setInput('selected', 'usd');
		fixture.detectChanges();
		expect(component.selection()).toEqual(jasmine.objectContaining({unit: 'usd', amount: 450, caption: 'Cedar'}));
		expect(fixture.nativeElement.textContent).toContain('Cedar');
	});

	it('falls back to the first chip once the selected unit is no longer held', () => {
		fixture.componentRef.setInput('mints', [mint('mint-1', 'Cedar', ['sat', 'usd'])]);
		fixture.componentRef.setInput('balances', [balance('mint-1', 'sat', 1000), balance('mint-1', 'usd', 0)]);
		fixture.componentRef.setInput('selected', 'usd');
		expect(component.selection()).toEqual(jasmine.objectContaining({unit: 'sat', amount: 1000}));
	});

	it('leaves the mint unnamed until the wallet mints load', () => {
		fixture.componentRef.setInput('balances', [balance('mint-1', 'sat', 1000)]);
		expect(component.selection().caption).toBeNull();
	});

	it("hands the selected unit's balance to the amount", () => {
		fixture.componentRef.setInput('balances', [balance('mint-1', 'sat', 2100)]);
		fixture.detectChanges();
		expect(fixture.nativeElement.querySelector('orc-ecash-general-balance-amount').getAttribute('aria-label')).toBe('₿ 2,100');
	});

	it('shows the backup reminder only while one is due, and asks for the backup', () => {
		const chip = () => fixture.nativeElement.querySelector('[data-testid="ecash-general-balance-backup"]');
		expect(chip()).toBeNull();
		const asked = jasmine.createSpy('backup');
		component.backup.subscribe(asked);
		fixture.componentRef.setInput('backup_due', true);
		fixture.detectChanges();
		expect(chip().textContent).toContain('Back up wallet');
		chip().click();
		expect(asked).toHaveBeenCalledTimes(1);
	});

	it('converts sat to USD only when the oracle is enabled', () => {
		fixture.componentRef.setInput('balances', [balance('mint-1', 'sat', 100_000)]);
		fixture.componentRef.setInput('bitcoin_oracle_price', new BitcoinOraclePrice({date: 0, price: 100_000}));
		expect(component.selection().amount_oracle).toBeNull();

		fixture.componentRef.setInput('bitcoin_oracle_enabled', true);
		expect(component.selection().amount_oracle).toBe(10_000);
	});
});
