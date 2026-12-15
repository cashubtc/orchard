/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Application Dependencies */
import {FormPanelRef} from '@client/modules/form/services/form-panel/form-panel-ref';
import {ScanService} from '@client/modules/scan/services/scan/scan.service';
/* Native Dependencies */
import {OrcEcashSubsectionWalletModule} from '@client/modules/ecash/modules/ecash-subsection-wallet/ecash-subsection-wallet.module';
/* Local Dependencies */
import {EcashSubsectionWalletScanComponent} from './ecash-subsection-wallet-scan.component';

describe('EcashSubsectionWalletScanComponent', () => {
	let component: EcashSubsectionWalletScanComponent;
	let fixture: ComponentFixture<EcashSubsectionWalletScanComponent>;
	let scanned: string[];
	let backs: number;

	const button = (label: string): HTMLButtonElement =>
		Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button')).find(
			(candidate) => candidate.textContent?.includes(label) || candidate.getAttribute('aria-label') === label,
		)!;

	/** Renders the screen on a camera that opens as given */
	async function render(open: () => Promise<MediaStream>): Promise<void> {
		await TestBed.configureTestingModule({
			imports: [OrcEcashSubsectionWalletModule],
			providers: [
				{provide: FormPanelRef, useValue: {close: jasmine.createSpy('close')}},
				{provide: ScanService, useValue: {open}},
			],
		}).compileComponents();
		fixture = TestBed.createComponent(EcashSubsectionWalletScanComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('hint', 'Point the camera at a token’s QR code');
		scanned = [];
		backs = 0;
		component.scanned.subscribe((text) => scanned.push(text));
		component.back.subscribe(() => backs++);
		fixture.detectChanges();
		await fixture.whenStable();
		fixture.detectChanges();
	}

	afterEach(() => fixture.destroy());

	it('points the camera at what the hint says, and goes back from its arrow', async () => {
		await render(() => new Promise(() => undefined));
		expect(component).toBeTruthy();
		expect(fixture.nativeElement.textContent).toContain('Scan QR code');
		expect(fixture.nativeElement.textContent).toContain('Point the camera at a token’s QR code');
		button('Back').click();
		expect(backs).toBe(1);
	});

	it('drops the hint once the camera can’t scan', async () => {
		await render(() => Promise.reject(new DOMException('', 'NotAllowedError')));
		expect(fixture.nativeElement.textContent).toContain('Camera access is blocked');
		expect(fixture.nativeElement.textContent).not.toContain('Point the camera');
	});

	it('pastes instead: the clipboard’s text, or back to the field where the browser won’t share it', async () => {
		await render(() => new Promise(() => undefined));
		const read = spyOn(navigator.clipboard, 'readText').and.resolveTo('lnbc1pasted');
		button('Paste instead').click();
		await fixture.whenStable();
		expect(scanned).toEqual(['lnbc1pasted']);

		read.and.rejectWith(new DOMException('', 'NotAllowedError'));
		button('Paste instead').click();
		await fixture.whenStable();
		expect(backs).toBe(1);
	});
});
