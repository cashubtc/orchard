/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Native Dependencies */
import {OrcEcashSubsectionWalletModule} from '@client/modules/ecash/modules/ecash-subsection-wallet/ecash-subsection-wallet.module';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
/* Local Dependencies */
import {EcashSubsectionWalletMintPickerComponent} from './ecash-subsection-wallet-mint-picker.component';

describe('EcashSubsectionWalletMintPickerComponent', () => {
	let component: EcashSubsectionWalletMintPickerComponent;
	let fixture: ComponentFixture<EcashSubsectionWalletMintPickerComponent>;

	const NUTS = {nut4: {disabled: false, methods: []}, nut5: {disabled: false, methods: []}};
	const mint = (id: string, name: string, urls: string[], is_orchard = false): EcashMint =>
		new EcashMint({id, urls, is_orchard, created_at: 0, info: {name, nuts: NUTS}});
	const cedar = mint('cedar', 'Cedar Mint', ['https://mint.cedar.example']);
	const kelp = mint('kelp', 'Kelp Mint', ['https://mint.kelp.example']);
	const fern = mint('fern', 'Fern Mint', ['https://mint.fern.example']);
	const orchard = mint('orchard', 'Orchard Mint', [], true);

	const rows = (): HTMLButtonElement[] => Array.from(fixture.nativeElement.querySelectorAll('[role="radio"]'));

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcEcashSubsectionWalletModule],
		}).compileComponents();

		fixture = TestBed.createComponent(EcashSubsectionWalletMintPickerComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('mints', [fern, cedar, orchard, kelp]);
		fixture.componentRef.setInput('balances', [
			new EcashBalance({mint_id: 'cedar', unit: 'sat', balance: 12400}),
			new EcashBalance({mint_id: 'kelp', unit: 'usd', balance: 150}),
			new EcashBalance({mint_id: 'orchard', unit: 'sat', balance: 900}),
		]);
		fixture.componentRef.setInput('unit', 'sat');
		fixture.componentRef.setInput('selected', 'cedar');
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('lists the mints holding the unit with their balance, then the ones it cannot send from, saying why', () => {
		const text = (): (string | undefined)[] => rows().map((row) => row.textContent?.replace(/\s+/g, ''));
		expect(text()[0]).toContain('CedarMint₿12,400');
		expect(text()[1]).toContain('FernMintNobalance');
		expect(text()[2]).toContain('ORCHARD');
		expect(text()[2]).toContain('NopublicURL');
		expect(text()[3]).toContain('KelpMintNobalance');
		expect(rows().map((row) => row.getAttribute('aria-disabled'))).toEqual(['false', 'true', 'true', 'true']);
		expect(rows().map((row) => row.getAttribute('aria-checked'))).toEqual(['true', 'false', 'false', 'false']);

		fixture.componentRef.setInput('unit', 'usd');
		fixture.detectChanges();
		expect(text()[0]).toContain('KelpMint$1.50');
		expect(text()[2]).toContain('CedarMintNobalance');
	});

	it('lists the mints taking a method in the unit when receiving, whatever they hold, then the rest, saying why', () => {
		const bolt11 = (id: string, name: string, units: string[]): EcashMint =>
			new EcashMint({
				id,
				urls: [],
				is_orchard: false,
				created_at: 0,
				info: {name, nuts: {nut4: {disabled: false, methods: units.map((unit) => ({method: 'bolt11', unit}))}, nut5: NUTS.nut5}},
			});
		fixture.componentRef.setInput('mints', [bolt11('fern', 'Fern Mint', ['usd']), bolt11('cedar', 'Cedar Mint', ['sat'])]);
		fixture.componentRef.setInput('method', 'bolt11');
		fixture.detectChanges();
		const text = rows().map((row) => row.textContent?.replace(/\s+/g, ''));
		expect(text[0]).toContain('CedarMint₿12,400');
		expect(text[1]).toContain('FernMintNoBOLT11');
		expect(rows().map((row) => row.getAttribute('aria-disabled'))).toEqual(['false', 'true']);
	});

	it('lists the mints that pay out by a method in the unit and hold some when paying, whatever their URLs', () => {
		const melts = (id: string, name: string, units: string[], urls: string[] = []): EcashMint =>
			new EcashMint({
				id,
				urls,
				is_orchard: false,
				created_at: 0,
				info: {name, nuts: {nut4: NUTS.nut4, nut5: {disabled: false, methods: units.map((unit) => ({method: 'bolt11', unit}))}}},
			});
		fixture.componentRef.setInput('mints', [
			melts('fern', 'Fern Mint', ['usd']),
			melts('cedar', 'Cedar Mint', ['sat']),
			melts('orchard', 'Orchard Mint', ['sat']),
		]);
		fixture.componentRef.setInput('paying', ['bolt11']);
		fixture.detectChanges();
		const text = rows().map((row) => row.textContent?.replace(/\s+/g, ''));
		expect(text[0]).toContain('CedarMint₿12,400');
		expect(text[1]).toContain('OrchardMint₿900');
		expect(text[2]).toContain('FernMintNoBOLT11');
		expect(rows().map((row) => row.getAttribute('aria-disabled'))).toEqual(['false', 'false', 'true']);

		fixture.componentRef.setInput('paying', ['bolt11', 'bolt12']);
		fixture.detectChanges();
		expect(rows()[2].textContent?.replace(/\s+/g, '')).toContain('NoBOLT11orBOLT12');
	});

	it('picks a mint it can send from', () => {
		const picked = jasmine.createSpy('picked');
		component.pick.subscribe(picked);
		rows()[1].click();
		expect(picked).not.toHaveBeenCalled();

		rows()[0].click();
		expect(picked).toHaveBeenCalledOnceWith(cedar);
	});
});
