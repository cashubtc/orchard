/* Core Dependencies */
import {TestBed} from '@angular/core/testing';
import {HttpTestingController} from '@angular/common/http/testing';
/* Application Dependencies */
import {ApiService} from '@client/modules/api/services/api/api.service';
import {OrchardErrors} from '@client/modules/error/classes/error.class';
/* Local Dependencies */
import {ArkService} from './ark.service';

describe('ArkService', () => {
	let service: ArkService;
	let http: HttpTestingController;
	let api: string;

	const movement = (id: number, created_at: number) => ({
		id,
		status: 'successful',
		subsystem: 'bark.lightning_receive',
		kind: 'receive',
		intended_balance_sat: 1000,
		effective_balance_sat: 1000,
		offchain_fee_sat: 0,
		sent_to: [],
		received_on: [],
		input_vtxo_count: 0,
		output_vtxo_count: 1,
		created_at,
		completed_at: created_at,
	});

	beforeEach(() => {
		TestBed.configureTestingModule({});
		service = TestBed.inject(ArkService);
		http = TestBed.inject(HttpTestingController);
		api = TestBed.inject(ApiService).api;
	});

	afterEach(() => http.verify());

	it('should be created', () => {
		expect(service).toBeTruthy();
	});

	it('asks for movements with the refresh filter and orders them newest first', () => {
		let ids: number[] = [];
		service.loadArkMovements(false).subscribe((movements) => (ids = movements.map((m) => m.id)));
		const request = http.expectOne(api);
		expect(request.request.body.variables).toEqual({include_refresh: false});
		request.flush({data: {ark_movements: [movement(1, 100), movement(2, 300), movement(3, 200)]}});
		expect(ids).toEqual([2, 3, 1]);
	});

	it('labels movements by subsystem', () => {
		let label = '';
		service.loadArkMovements().subscribe((movements) => (label = movements[0].label));
		http.expectOne(api).flush({data: {ark_movements: [movement(1, 100)]}});
		expect(label).toBe('Lightning receive');
	});

	it('sends board without an amount to board everything', () => {
		service.board(null).subscribe();
		const request = http.expectOne(api);
		expect(request.request.body.variables).toEqual({ark_board: {amount_sat: null}});
		request.flush({data: {ark_board: {amount_sat: 5000, movement_id: 1, funding_txid: 'ab'}}});
	});

	it("turns the server's errors into OrchardErrors so barkd's text reaches the operator", () => {
		let error: unknown = null;
		service.sendOnchain('tb1qxyz', 1000).subscribe({error: (e) => (error = e)});
		http.expectOne(api).flush({
			data: null,
			errors: [{message: 'ArkRpcActionError', extensions: {code: 130002, details: 'insufficient funds'}}],
		});
		expect(error instanceof OrchardErrors).toBeTrue();
		expect((error as OrchardErrors).errors[0].details).toBe('insufficient funds');
	});

	it('caches the Ark server info', () => {
		const info = {
			network: 'signet',
			server_pubkey: '02ab',
			round_interval: '30s',
			vtxo_expiry_delta: 144,
			vtxo_exit_delta: 12,
			min_board_amount_sat: 20000,
			required_board_confirmations: 1,
		};
		service.loadArkInfo().subscribe();
		http.expectOne(api).flush({data: {ark_info: info}});
		let network = '';
		service.loadArkInfo().subscribe((cached) => (network = cached.network));
		http.expectNone(api);
		expect(network).toBe('signet');
	});
});
