/* Core Dependencies */
import {Injectable, inject} from '@angular/core';
import {HttpClient} from '@angular/common/http';
/* Vendor Dependencies */
import {BehaviorSubject, catchError, filter, map, Observable, of, retry, take, tap, throwError, timer} from 'rxjs';
/* Application Dependencies */
import {getApiQuery} from '@client/modules/api/helpers/api.helpers';
import {OrchardErrors} from '@client/modules/error/classes/error.class';
import {OrchardRes} from '@client/modules/api/types/api.types';
import {CacheService} from '@client/modules/cache/services/cache/cache.service';
import {ApiService} from '@client/modules/api/services/api/api.service';
import {ApiSocketService} from '@client/modules/api/services/api-socket/api-socket.service';
/* Native Dependencies */
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
import {EcashMintStatus} from '@client/modules/ecash/classes/ecash-mint-status.class';
import {EcashMintLookup} from '@client/modules/ecash/classes/ecash-mint-lookup.class';
import {EcashOperation} from '@client/modules/ecash/classes/ecash-operation.class';
import {EcashSeed} from '@client/modules/ecash/classes/ecash-seed.class';
import {EcashSendTokenPreview} from '@client/modules/ecash/classes/ecash-send-token-preview.class';
import {EcashMeltQuote} from '@client/modules/ecash/classes/ecash-melt-quote.class';
import {EcashMintQuote} from '@client/modules/ecash/classes/ecash-mint-quote.class';
import {EcashReceiveTokenPreview} from '@client/modules/ecash/classes/ecash-receive-token-preview.class';
import {
	EcashMintsResponse,
	EcashBalancesResponse,
	EcashMintStatusResponse,
	EcashSeedResponse,
	EcashOperationsDataResponse,
	EcashIssueResponse,
	EcashMintLookupResponse,
	EcashMintAddResponse,
	EcashMintRemoveResponse,
	EcashMintRefreshResponse,
	EcashSeedRevealResponse,
	EcashSeedBackupResponse,
	EcashOperationResponse,
	EcashOperationTokenResponse,
	EcashSendTokenPreviewResponse,
	EcashSendTokenResponse,
	EcashSendReclaimResponse,
	EcashMeltQuoteNewResponse,
	EcashMeltQuotePayResponse,
	EcashReceiveTokenPreviewResponse,
	EcashReceiveTokenResponse,
	EcashMintQuoteNewResponse,
	EcashMintQuoteOpenResponse,
	EcashOperationWatchResponse,
	EcashMintQuoteWatchResponse,
} from '@client/modules/ecash/types/ecash.types';
/* Local Dependencies */
import {
	ECASH_MINTS_QUERY,
	ECASH_BALANCES_QUERY,
	ECASH_MINT_STATUS_QUERY,
	ECASH_SEED_QUERY,
	ECASH_OPERATIONS_DATA_QUERY,
	ECASH_ISSUE_MUTATION,
	ECASH_MINT_LOOKUP_QUERY,
	ECASH_MINT_ADD_MUTATION,
	ECASH_MINT_REMOVE_MUTATION,
	ECASH_MINT_REFRESH_MUTATION,
	ECASH_SEED_REVEAL_MUTATION,
	ECASH_SEED_BACKUP_MUTATION,
	ECASH_OPERATION_QUERY,
	ECASH_OPERATION_TOKEN_QUERY,
	ECASH_SEND_TOKEN_PREVIEW_QUERY,
	ECASH_SEND_TOKEN_MUTATION,
	ECASH_SEND_RECLAIM_MUTATION,
	ECASH_MELT_QUOTE_NEW_MUTATION,
	ECASH_MELT_QUOTE_PAY_MUTATION,
	ECASH_RECEIVE_TOKEN_PREVIEW_QUERY,
	ECASH_RECEIVE_TOKEN_MUTATION,
	ECASH_MINT_QUOTE_NEW_MUTATION,
	ECASH_MINT_QUOTE_OPEN_MUTATION,
	ECASH_OPERATION_WATCH_SUBSCRIPTION,
	ECASH_MINT_QUOTE_WATCH_SUBSCRIPTION,
} from './ecash.queries';
/* Shared Dependencies */
import {
	MutationEcash_Melt_Quote_NewArgs,
	MutationEcash_Melt_Quote_PayArgs,
	MutationEcash_Mint_Quote_NewArgs,
	MutationEcash_Mint_Quote_OpenArgs,
	MutationEcash_Receive_TokenArgs,
	MutationEcash_Send_TokenArgs,
	QueryEcash_OperationsArgs,
	QueryEcash_Send_Token_PreviewArgs,
	WalletOperationState,
} from '@shared/generated.types';

const WATCH_RETRY_MS = 1_000;
const WATCH_RETRY_MAX_MS = 30_000;

@Injectable({
	providedIn: 'root',
})
export class EcashService {
	private readonly http = inject(HttpClient);
	private readonly cache = inject(CacheService);
	private readonly apiService = inject(ApiService);
	private readonly apiSocketService = inject(ApiSocketService);

	private readonly CACHE_KEYS = {
		MINTS: 'ecash-mints',
		BALANCES: 'ecash-balances',
	};
	private readonly CACHE_DURATIONS = {
		[this.CACHE_KEYS.MINTS]: 5 * 60 * 1000, // 5 minutes
		[this.CACHE_KEYS.BALANCES]: 1 * 60 * 1000, // 1 minute
	};

	/* Subjects for caching */
	private readonly mints_subject: BehaviorSubject<EcashMint[] | null> = this.cache.createCache<EcashMint[]>(
		this.CACHE_KEYS.MINTS,
		this.CACHE_DURATIONS[this.CACHE_KEYS.MINTS],
	);
	private readonly balances_subject: BehaviorSubject<EcashBalance[] | null> = this.cache.createCache<EcashBalance[]>(
		this.CACHE_KEYS.BALANCES,
		this.CACHE_DURATIONS[this.CACHE_KEYS.BALANCES],
	);

	/* *******************************************************
		Cache
	******************************************************** */

	/** Drops the cached mints, so the next load refetches them */
	public clearMintsCache(): void {
		this.cache.clearCache(this.CACHE_KEYS.MINTS);
	}

	/** Drops the cached balances, so the next load refetches them */
	public clearBalancesCache(): void {
		this.cache.clearCache(this.CACHE_KEYS.BALANCES);
	}

	/* *******************************************************
		Queries
	******************************************************** */

	/** The mints in the current user's wallet */
	public loadMints(): Observable<EcashMint[]> {
		if (this.mints_subject.value && this.cache.isCacheValid(this.CACHE_KEYS.MINTS)) return of(this.mints_subject.value);
		const query = getApiQuery(ECASH_MINTS_QUERY);
		return this.http.post<OrchardRes<EcashMintsResponse>>(this.apiService.api, query).pipe(
			map((response) => {
				if (response.errors) throw new OrchardErrors(response.errors);
				return response.data.ecash_mints.map((mint) => new EcashMint(mint));
			}),
			tap((mints) => this.cache.updateCache(this.CACHE_KEYS.MINTS, mints)),
			catchError((error) => throwError(() => error)),
		);
	}

	/** The current user's balances by mint and unit */
	public loadBalances(): Observable<EcashBalance[]> {
		if (this.balances_subject.value && this.cache.isCacheValid(this.CACHE_KEYS.BALANCES)) return of(this.balances_subject.value);
		const query = getApiQuery(ECASH_BALANCES_QUERY);
		return this.http.post<OrchardRes<EcashBalancesResponse>>(this.apiService.api, query).pipe(
			map((response) => {
				if (response.errors) throw new OrchardErrors(response.errors);
				return response.data.ecash_balances.map((balance) => new EcashBalance(balance));
			}),
			tap((balances) => this.cache.updateCache(this.CACHE_KEYS.BALANCES, balances)),
			catchError((error) => throwError(() => error)),
		);
	}

	/** Whether the wallet mints answer, or just one; the server shares each result for a minute, so it isn't cached here */
	public loadMintStatuses(mint_id: string | null = null): Observable<EcashMintStatus[]> {
		const query = getApiQuery(ECASH_MINT_STATUS_QUERY, {mint_id});
		return this.http.post<OrchardRes<EcashMintStatusResponse>>(this.apiService.api, query).pipe(
			map((response) => {
				if (response.errors) throw new OrchardErrors(response.errors);
				return response.data.ecash_mint_status.map((status) => new EcashMintStatus(status));
			}),
			catchError((error) => throwError(() => error)),
		);
	}

	/** The seed's backup status, or null before the wallet is first used */
	public loadSeed(): Observable<EcashSeed | null> {
		const query = getApiQuery(ECASH_SEED_QUERY);
		return this.http.post<OrchardRes<EcashSeedResponse>>(this.apiService.api, query).pipe(
			map((response) => {
				if (response.errors) throw new OrchardErrors(response.errors);
				return response.data.ecash_seed ? new EcashSeed(response.data.ecash_seed) : null;
			}),
			catchError((error) => throwError(() => error)),
		);
	}

	/** A page of wallet operations matching the filters, newest first, with the total count for paging */
	public getOperationsData(filters?: QueryEcash_OperationsArgs): Observable<{operations: EcashOperation[]; count: number}> {
		const query = getApiQuery(ECASH_OPERATIONS_DATA_QUERY, filters);
		return this.http.post<OrchardRes<EcashOperationsDataResponse>>(this.apiService.api, query).pipe(
			map((response) => {
				if (response.errors) throw new OrchardErrors(response.errors);
				return {
					operations: response.data.ecash_operations.map((operation) => new EcashOperation(operation)),
					count: response.data.ecash_operation_count.count,
				};
			}),
			catchError((error) => throwError(() => error)),
		);
	}

	/* *******************************************************
		Mutations
	******************************************************** */

	/** Issue ecash on the Orchard mint into the current user's wallet */
	public issueEcash(unit: string, amount: number, memo: string | null = null): Observable<EcashOperation> {
		const query = getApiQuery(ECASH_ISSUE_MUTATION, {unit, amount, memo});
		return this.http.post<OrchardRes<EcashIssueResponse>>(this.apiService.api, query).pipe(
			map((response) => {
				if (response.errors) throw new OrchardErrors(response.errors);
				return new EcashOperation(response.data.ecash_issue);
			}),
			catchError((error) => throwError(() => error)),
		);
	}

	/** Look a mint up by URL before adding it: its info, or the wallet mint it already is */
	public lookupMint(mint_url: string): Observable<EcashMintLookup> {
		const query = getApiQuery(ECASH_MINT_LOOKUP_QUERY, {mint_url});
		return this.http.post<OrchardRes<EcashMintLookupResponse>>(this.apiService.api, query).pipe(
			map((response) => {
				if (response.errors) throw new OrchardErrors(response.errors);
				return new EcashMintLookup(response.data.ecash_mint_lookup);
			}),
			catchError((error) => throwError(() => error)),
		);
	}

	/** Add a mint to the current user's wallet by URL */
	public addMint(mint_url: string): Observable<EcashMint> {
		const query = getApiQuery(ECASH_MINT_ADD_MUTATION, {mint_url});
		return this.http.post<OrchardRes<EcashMintAddResponse>>(this.apiService.api, query).pipe(
			map((response) => {
				if (response.errors) throw new OrchardErrors(response.errors);
				return new EcashMint(response.data.ecash_mint_add);
			}),
			catchError((error) => throwError(() => error)),
		);
	}

	/** Remove a mint from the current user's wallet */
	public removeMint(mint_id: string): Observable<boolean> {
		const query = getApiQuery(ECASH_MINT_REMOVE_MUTATION, {mint_id});
		return this.http.post<OrchardRes<EcashMintRemoveResponse>>(this.apiService.api, query).pipe(
			map((response) => {
				if (response.errors) throw new OrchardErrors(response.errors);
				return response.data.ecash_mint_remove;
			}),
			catchError((error) => throwError(() => error)),
		);
	}

	/** Check a wallet mint now and settle the wallet's unfinished operations with it */
	public refreshMint(mint_id: string): Observable<EcashMintStatus> {
		const query = getApiQuery(ECASH_MINT_REFRESH_MUTATION, {mint_id});
		return this.http.post<OrchardRes<EcashMintRefreshResponse>>(this.apiService.api, query).pipe(
			map((response) => {
				if (response.errors) throw new OrchardErrors(response.errors);
				return new EcashMintStatus(response.data.ecash_mint_refresh);
			}),
			catchError((error) => throwError(() => error)),
		);
	}

	/** Reveal the wallet mnemonic after re-entering the account password */
	public revealSeed(password: string): Observable<string> {
		const query = getApiQuery(ECASH_SEED_REVEAL_MUTATION, {password});
		return this.http.post<OrchardRes<EcashSeedRevealResponse>>(this.apiService.api, query).pipe(
			map((response) => {
				if (response.errors) throw new OrchardErrors(response.errors);
				return response.data.ecash_seed_reveal;
			}),
			catchError((error) => throwError(() => error)),
		);
	}

	/** Confirm the mnemonic has been written down */
	public backupSeed(): Observable<EcashSeed> {
		const query = getApiQuery(ECASH_SEED_BACKUP_MUTATION);
		return this.http.post<OrchardRes<EcashSeedBackupResponse>>(this.apiService.api, query).pipe(
			map((response) => {
				if (response.errors) throw new OrchardErrors(response.errors);
				return new EcashSeed(response.data.ecash_seed_backup);
			}),
			catchError((error) => throwError(() => error)),
		);
	}

	/* *******************************************************
		Send
	******************************************************** */

	/** What sending a token would cost, the redeemer's fee included; max finds the most it can carry, and nothing is reserved */
	public previewSendToken(args: QueryEcash_Send_Token_PreviewArgs): Observable<EcashSendTokenPreview> {
		const query = getApiQuery(ECASH_SEND_TOKEN_PREVIEW_QUERY, args);
		return this.http.post<OrchardRes<EcashSendTokenPreviewResponse>>(this.apiService.api, query).pipe(
			map((response) => {
				if (response.errors) throw new OrchardErrors(response.errors);
				return new EcashSendTokenPreview(response.data.ecash_send_token_preview);
			}),
			catchError((error) => throwError(() => error)),
		);
	}

	/** Send ecash as a token; loadOperationToken gives the token itself */
	public sendToken(args: MutationEcash_Send_TokenArgs): Observable<EcashOperation> {
		const query = getApiQuery(ECASH_SEND_TOKEN_MUTATION, args);
		return this.http.post<OrchardRes<EcashSendTokenResponse>>(this.apiService.api, query).pipe(
			map((response) => {
				if (response.errors) throw new OrchardErrors(response.errors);
				return new EcashOperation(response.data.ecash_send_token);
			}),
			catchError((error) => throwError(() => error)),
		);
	}

	/** Take back what's still unclaimed of a sent token */
	public reclaimSend(id: string): Observable<EcashOperation> {
		const query = getApiQuery(ECASH_SEND_RECLAIM_MUTATION, {id});
		return this.http.post<OrchardRes<EcashSendReclaimResponse>>(this.apiService.api, query).pipe(
			map((response) => {
				if (response.errors) throw new OrchardErrors(response.errors);
				return new EcashOperation(response.data.ecash_send_reclaim);
			}),
			catchError((error) => throwError(() => error)),
		);
	}

	/** Quote paying an invoice, offer or address at a mint; nothing is stored until it's paid */
	public newMeltQuote(args: MutationEcash_Melt_Quote_NewArgs): Observable<EcashMeltQuote> {
		const query = getApiQuery(ECASH_MELT_QUOTE_NEW_MUTATION, args);
		return this.http.post<OrchardRes<EcashMeltQuoteNewResponse>>(this.apiService.api, query).pipe(
			map((response) => {
				if (response.errors) throw new OrchardErrors(response.errors);
				return new EcashMeltQuote(response.data.ecash_melt_quote_new);
			}),
			catchError((error) => throwError(() => error)),
		);
	}

	/** Pay a melt quote from the wallet, at the chosen onchain speed when there are several */
	public payMeltQuote(args: MutationEcash_Melt_Quote_PayArgs): Observable<EcashOperation> {
		const query = getApiQuery(ECASH_MELT_QUOTE_PAY_MUTATION, args);
		return this.http.post<OrchardRes<EcashMeltQuotePayResponse>>(this.apiService.api, query).pipe(
			map((response) => {
				if (response.errors) throw new OrchardErrors(response.errors);
				return new EcashOperation(response.data.ecash_melt_quote_pay);
			}),
			catchError((error) => throwError(() => error)),
		);
	}

	/* *******************************************************
		Receive
	******************************************************** */

	/** What a token holds and which wallet mint it's from, before receiving it */
	public previewReceiveToken(token: string): Observable<EcashReceiveTokenPreview> {
		const query = getApiQuery(ECASH_RECEIVE_TOKEN_PREVIEW_QUERY, {token});
		return this.http.post<OrchardRes<EcashReceiveTokenPreviewResponse>>(this.apiService.api, query).pipe(
			map((response) => {
				if (response.errors) throw new OrchardErrors(response.errors);
				return new EcashReceiveTokenPreview(response.data.ecash_receive_token_preview);
			}),
			catchError((error) => throwError(() => error)),
		);
	}

	/** Receive a token into the wallet, adding its mint first when asked */
	public receiveToken(args: MutationEcash_Receive_TokenArgs): Observable<EcashOperation> {
		const query = getApiQuery(ECASH_RECEIVE_TOKEN_MUTATION, args);
		return this.http.post<OrchardRes<EcashReceiveTokenResponse>>(this.apiService.api, query).pipe(
			map((response) => {
				if (response.errors) throw new OrchardErrors(response.errors);
				return new EcashOperation(response.data.ecash_receive_token);
			}),
			catchError((error) => throwError(() => error)),
		);
	}

	/** Make an invoice, offer or address to receive with, reusing an unpaid one with the same terms */
	public newMintQuote(args: MutationEcash_Mint_Quote_NewArgs): Observable<EcashMintQuote> {
		const query = getApiQuery(ECASH_MINT_QUOTE_NEW_MUTATION, args);
		return this.http.post<OrchardRes<EcashMintQuoteNewResponse>>(this.apiService.api, query).pipe(
			map((response) => {
				if (response.errors) throw new OrchardErrors(response.errors);
				return new EcashMintQuote(response.data.ecash_mint_quote_new);
			}),
			catchError((error) => throwError(() => error)),
		);
	}

	/** Open the offer or address a receive screen shows, making one when the mint has none */
	public openMintQuote(args: MutationEcash_Mint_Quote_OpenArgs): Observable<EcashMintQuote> {
		const query = getApiQuery(ECASH_MINT_QUOTE_OPEN_MUTATION, args);
		return this.http.post<OrchardRes<EcashMintQuoteOpenResponse>>(this.apiService.api, query).pipe(
			map((response) => {
				if (response.errors) throw new OrchardErrors(response.errors);
				return new EcashMintQuote(response.data.ecash_mint_quote_open);
			}),
			catchError((error) => throwError(() => error)),
		);
	}

	/* *******************************************************
		Operations
	******************************************************** */

	/** One wallet operation as it's stored */
	public loadOperation(id: string): Observable<EcashOperation> {
		const query = getApiQuery(ECASH_OPERATION_QUERY, {id});
		return this.http.post<OrchardRes<EcashOperationResponse>>(this.apiService.api, query).pipe(
			map((response) => {
				if (response.errors) throw new OrchardErrors(response.errors);
				return new EcashOperation(response.data.ecash_operation);
			}),
			catchError((error) => throwError(() => error)),
		);
	}

	/** The token a send carries; only this call hands it out */
	public loadOperationToken(id: string): Observable<string> {
		const query = getApiQuery(ECASH_OPERATION_TOKEN_QUERY, {id});
		return this.http.post<OrchardRes<EcashOperationTokenResponse>>(this.apiService.api, query).pipe(
			map((response) => {
				if (response.errors) throw new OrchardErrors(response.errors);
				return response.data.ecash_operation_token;
			}),
			catchError((error) => throwError(() => error)),
		);
	}

	/* *******************************************************
		Watches
	******************************************************** */

	/** An operation now, then each change until it's final; unsubscribing ends the watch */
	public watchOperation(id: string): Observable<EcashOperation> {
		return this.watch<EcashOperationWatchResponse>(ECASH_OPERATION_WATCH_SUBSCRIPTION, {id}).pipe(
			map((data) => new EcashOperation(data.ecash_operation_watch)),
		);
	}

	/** An operation once it stops executing: finalized, failed, or a sent token waiting to be claimed */
	public watchSettled(id: string): Observable<EcashOperation> {
		return this.watchOperation(id).pipe(
			filter((operation) => operation.state !== WalletOperationState.Executing),
			take(1),
		);
	}

	/** An operation as it settles: as it came when it already has, else once its watch sees it stop executing */
	public settle(operation: EcashOperation): Observable<EcashOperation> {
		return operation.state === WalletOperationState.Executing ? this.watchSettled(operation.id) : of(operation);
	}

	/** An operation once it ends: finished, taken back or failed, past executing and pending alike */
	public watchEnded(id: string): Observable<EcashOperation> {
		return this.watchOperation(id).pipe(
			filter((operation) => operation.ended),
			take(1),
		);
	}

	/** An operation as it goes: as it came when it has already ended, else each change its watch sees, ending with it */
	public follow(operation: EcashOperation): Observable<EcashOperation> {
		return operation.ended ? of(operation) : this.watchOperation(operation.id);
	}

	/** A mint quote now, then each change until it takes no more payments; unsubscribing ends the watch */
	public watchMintQuote(id: string): Observable<EcashMintQuote> {
		return this.watch<EcashMintQuoteWatchResponse>(ECASH_MINT_QUOTE_WATCH_SUBSCRIPTION, {id}).pipe(
			map((data) => new EcashMintQuote(data.ecash_mint_quote_watch)),
		);
	}

	/** A watch that resubscribes after its socket drops, backing off until a message arrives; the server sends the current state first, so nothing is missed, and a refusal ends it */
	private watch<T>(query: string, variables: Record<string, unknown>): Observable<T> {
		return this.apiSocketService.subscribe<T>(query, variables).pipe(
			retry({
				delay: (error: unknown, attempt: number) =>
					error instanceof OrchardErrors
						? throwError(() => error)
						: timer(Math.min(WATCH_RETRY_MS * 2 ** (attempt - 1), WATCH_RETRY_MAX_MS)),
				resetOnSuccess: true,
			}),
		);
	}
}
