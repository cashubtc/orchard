/* Core Dependencies */
import {Injectable, inject} from '@angular/core';
import {HttpClient} from '@angular/common/http';
/* Vendor Dependencies */
import {BehaviorSubject, Observable, catchError, map, of, shareReplay, tap, throwError} from 'rxjs';
/* Application Dependencies */
import {getApiQuery} from '@client/modules/api/helpers/api.helpers';
import {OrchardErrors} from '@client/modules/error/classes/error.class';
import {OrchardRes} from '@client/modules/api/types/api.types';
import {CacheService} from '@client/modules/cache/services/cache/cache.service';
import {ApiService} from '@client/modules/api/services/api/api.service';
/* Native Dependencies */
import {ArkInfo} from '@client/modules/ark/classes/ark-info.class';
import {ArkBalance} from '@client/modules/ark/classes/ark-balance.class';
import {ArkMovement} from '@client/modules/ark/classes/ark-movement.class';
import {ArkVtxo} from '@client/modules/ark/classes/ark-vtxo.class';
import {
	ArkBalanceResponse,
	ArkBoardResponse,
	ArkInfoResponse,
	ArkLightningInvoiceCreateResponse,
	ArkLightningPayResponse,
	ArkMovementsResponse,
	ArkOffboardAllResponse,
	ArkOnchainAddressCreateResponse,
	ArkSendOnchainResponse,
	ArkVtxosResponse,
} from '@client/modules/ark/types/ark.types';
/* Local Dependencies */
import {
	ARK_BALANCE_QUERY,
	ARK_BOARD_MUTATION,
	ARK_INFO_QUERY,
	ARK_LIGHTNING_INVOICE_CREATE_MUTATION,
	ARK_LIGHTNING_PAY_MUTATION,
	ARK_MOVEMENTS_QUERY,
	ARK_OFFBOARD_ALL_MUTATION,
	ARK_ONCHAIN_ADDRESS_CREATE_MUTATION,
	ARK_SEND_ONCHAIN_MUTATION,
	ARK_VTXOS_QUERY,
} from './ark.queries';
/* Shared Dependencies */
import {OrchardArkBoard, OrchardArkLightningPayment} from '@shared/generated.types';

@Injectable({
	providedIn: 'root',
})
export class ArkService {
	private readonly http = inject(HttpClient);
	private readonly cache = inject(CacheService);
	private readonly apiService = inject(ApiService);

	public readonly CACHE_KEYS = {
		ARK_INFO: 'ark-info',
	};

	private readonly CACHE_DURATIONS = {
		[this.CACHE_KEYS.ARK_INFO]: 30 * 60 * 1000, // 30 minutes; server parameters rarely change
	};

	/* Subjects for caching */
	private readonly ark_info_subject: BehaviorSubject<ArkInfo | null> = this.cache.createCache<ArkInfo>(
		this.CACHE_KEYS.ARK_INFO,
		this.CACHE_DURATIONS[this.CACHE_KEYS.ARK_INFO],
	);

	/* Observables for caching (rapid request caching) */
	private ark_info_observable: Observable<ArkInfo> | null = null;

	public get ark_info$(): Observable<ArkInfo | null> {
		return this.ark_info_subject.asObservable();
	}

	/* *******************************************************
		Queries
	******************************************************** */

	/** Loads the Ark server parameters, from cache while it is fresh */
	public loadArkInfo(): Observable<ArkInfo> {
		if (this.ark_info_subject.value && this.cache.isCacheValid(this.CACHE_KEYS.ARK_INFO)) return of(this.ark_info_subject.value);
		if (this.ark_info_observable) return this.ark_info_observable;

		this.ark_info_observable = this.request<ArkInfoResponse>(ARK_INFO_QUERY).pipe(
			map((data) => new ArkInfo(data.ark_info)),
			tap((info) => {
				this.cache.updateCache(this.CACHE_KEYS.ARK_INFO, info);
				this.ark_info_subject.next(info);
				this.ark_info_observable = null;
			}),
			shareReplay(1),
			catchError((error) => {
				this.ark_info_observable = null;
				return throwError(() => error);
			}),
		);
		return this.ark_info_observable;
	}

	/** Loads the wallet's off-chain and on-chain balance; never cached, as actions change it */
	public loadArkBalance(): Observable<ArkBalance> {
		return this.request<ArkBalanceResponse>(ARK_BALANCE_QUERY).pipe(map((data) => new ArkBalance(data.ark_balance)));
	}

	/**
	 * Loads the wallet's movements, newest first
	 * @param {boolean} include_refresh - whether refreshes (round movements) are included
	 */
	public loadArkMovements(include_refresh: boolean = true): Observable<ArkMovement[]> {
		return this.request<ArkMovementsResponse>(ARK_MOVEMENTS_QUERY, {include_refresh}).pipe(
			map((data) => data.ark_movements.map((movement) => new ArkMovement(movement)).sort((a, b) => b.created_at - a.created_at)),
		);
	}

	/**
	 * Loads the wallet's VTXOs
	 * @param {boolean} all - include spent VTXOs as well as the ones the wallet holds
	 */
	public loadArkVtxos(all: boolean = false): Observable<ArkVtxo[]> {
		return this.request<ArkVtxosResponse>(ARK_VTXOS_QUERY, {all}).pipe(map((data) => data.ark_vtxos.map((vtxo) => new ArkVtxo(vtxo))));
	}

	/* *******************************************************
		Mutations
	******************************************************** */

	/** Creates a BOLT11 invoice paid into the Ark wallet */
	public createLightningInvoice(amount_sat: number, description: string | null): Observable<string> {
		const variables = {ark_lightning_invoice: {amount_sat, description}};
		return this.request<ArkLightningInvoiceCreateResponse>(ARK_LIGHTNING_INVOICE_CREATE_MUTATION, variables).pipe(
			map((data) => data.ark_lightning_invoice_create.invoice),
		);
	}

	/** Pays a Lightning destination from the Ark wallet; the amount is needed only where the destination carries none */
	public payLightning(destination: string, amount_sat: number | null): Observable<OrchardArkLightningPayment> {
		const variables = {ark_lightning_pay: {destination, amount_sat}};
		return this.request<ArkLightningPayResponse>(ARK_LIGHTNING_PAY_MUTATION, variables).pipe(map((data) => data.ark_lightning_pay));
	}

	/** Boards on-chain funds into Ark; no amount boards the whole on-chain balance */
	public board(amount_sat: number | null): Observable<OrchardArkBoard> {
		const variables = {ark_board: {amount_sat}};
		return this.request<ArkBoardResponse>(ARK_BOARD_MUTATION, variables).pipe(map((data) => data.ark_board));
	}

	/** Sends an amount on-chain out of the Ark balance, returning the txid */
	public sendOnchain(destination: string, amount_sat: number): Observable<string> {
		const variables = {ark_send_onchain: {destination, amount_sat}};
		return this.request<ArkSendOnchainResponse>(ARK_SEND_ONCHAIN_MUTATION, variables).pipe(map((data) => data.ark_send_onchain.txid));
	}

	/** Offboards every VTXO; no address offboards to the wallet's own on-chain wallet */
	public offboardAll(address: string | null): Observable<string> {
		const variables = {ark_offboard_all: {address}};
		return this.request<ArkOffboardAllResponse>(ARK_OFFBOARD_ALL_MUTATION, variables).pipe(map((data) => data.ark_offboard_all.txid));
	}

	/** Gets a new on-chain address of the Ark wallet, to fund a board */
	public createOnchainAddress(): Observable<string> {
		return this.request<ArkOnchainAddressCreateResponse>(ARK_ONCHAIN_ADDRESS_CREATE_MUTATION).pipe(
			map((data) => data.ark_onchain_address_create.address),
		);
	}

	/* *******************************************************
		Request
	******************************************************** */

	/** Posts a query to the API, turning GraphQL errors into OrchardErrors */
	private request<T>(query: string, variables?: Record<string, unknown>): Observable<T> {
		return this.http.post<OrchardRes<T>>(this.apiService.api, getApiQuery(query, variables)).pipe(
			map((response) => {
				if (response.errors) throw new OrchardErrors(response.errors);
				return response.data;
			}),
		);
	}
}
