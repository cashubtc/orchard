/* Vendor Dependencies */
import {DataSource} from 'typeorm';
/* Application Dependencies */
import {getDataDir} from '../config/configuration.helpers.js';
import {User} from '../modules/user/user.entity.js';
import {UserSession} from '../modules/user/user-session.entity.js';
import {Invite} from '../modules/invite/invite.entity.js';
import {TokenBlacklist} from '../modules/auth/token-blacklist.entity.js';
import {Setting} from '../modules/setting/setting.entity.js';
import {UTXOracle} from '../modules/bitcoin/utxoracle/utxoracle.entity.js';
import {AnalyticsCheckpoint} from '../modules/analytics/analytics-checkpoint.entity.js';
import {LightningAnalytics} from '../modules/lightning/analytics/lnanalytics.entity.js';
import {MintAnalytics} from '../modules/cashu/mintanalytics/mintanalytics.entity.js';
import {EventLog} from '../modules/event/event.entity.js';
import {EventLogDetail} from '../modules/event/event-detail.entity.js';
import {Agent} from '../modules/ai/agent/agent.entity.js';
import {AgentRun} from '../modules/ai/agent/agent-run.entity.js';
import {Conversation} from '../modules/ai/conversation/conversation.entity.js';
import {BitcoinAnalytics} from '../modules/bitcoin/analytics/btcanalytics.entity.js';
import {SystemMetrics} from '../modules/system/metrics/sysmetrics.entity.js';
import {MintMetrics} from '../modules/cashu/mintmetrics/mintmetrics.entity.js';
import {CashuWalletSeed} from '../modules/cashu/wallet/seed/cashuwalletseed.entity.js';
import {CashuWalletCounter} from '../modules/cashu/wallet/saga/cashuwalletcounter.entity.js';
import {CashuWalletProof} from '../modules/cashu/wallet/proof/cashuwalletproof.entity.js';
import {CashuWalletOperation} from '../modules/cashu/wallet/saga/cashuwalletoperation.entity.js';
import {CashuWalletMint} from '../modules/cashu/wallet/mint/cashuwalletmint.entity.js';
import {CashuWalletMintInfo} from '../modules/cashu/wallet/mint/cashuwalletmintinfo.entity.js';
import {CashuWalletMintKeyset} from '../modules/cashu/wallet/mint/cashuwalletmintkeyset.entity.js';
import {CashuWalletMintQuote} from '../modules/cashu/wallet/mintquote/cashuwalletmintquote.entity.js';
/* Local Dependencies */
import * as migrations from './migrations/index.js';

export const AppDataSource = new DataSource({
	type: 'better-sqlite3',
	database: `${getDataDir()}/orchard.db`,
	entities: [
		User,
		UserSession,
		Invite,
		TokenBlacklist,
		Setting,
		UTXOracle,
		AnalyticsCheckpoint,
		LightningAnalytics,
		MintAnalytics,
		BitcoinAnalytics,
		EventLog,
		EventLogDetail,
		Agent,
		AgentRun,
		Conversation,
		SystemMetrics,
		MintMetrics,
		CashuWalletSeed,
		CashuWalletCounter,
		CashuWalletProof,
		CashuWalletOperation,
		CashuWalletMint,
		CashuWalletMintInfo,
		CashuWalletMintKeyset,
		CashuWalletMintQuote,
	],
	migrations: Object.values(migrations),
	synchronize: false,
});
