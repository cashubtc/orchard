/* Core Dependencies */
import {Field, InputType} from '@nestjs/graphql';

/* Application Dependencies */
import type {ServiceInputValues} from '#server/modules/service-config/types/service-test.types';

@InputType({
	description:
		'Connection values of one service. While the type stays the same, a field left out keeps its stored value and an empty string clears it; a new type starts from the given values alone. A credential is a file path or its content, and fields the service lacks are ignored',
})
export class ServiceConnectionInput implements ServiceInputValues {
	@Field(() => String, {nullable: true, description: 'Implementation: core, lnd, cln, tapd, cdk or nutshell'})
	type?: string;

	@Field(() => String, {nullable: true, description: 'RPC host'})
	host?: string;

	@Field(() => String, {nullable: true, description: 'RPC port'})
	port?: string;

	@Field(() => String, {nullable: true, description: 'Bitcoin only: RPC user'})
	user?: string;

	@Field(() => String, {nullable: true, description: 'Bitcoin only: RPC password'})
	password?: string;

	@Field(() => String, {nullable: true, description: 'lnd and tapd only: macaroon'})
	macaroon?: string;

	@Field(() => String, {nullable: true, description: 'TLS certificate: of the server for lnd and tapd, of the client for cln and mints'})
	cert?: string;

	@Field(() => String, {nullable: true, description: 'cln and mints only: client key'})
	key?: string;

	@Field(() => String, {nullable: true, description: 'cln and mints only: CA certificate'})
	ca?: string;

	@Field(() => Boolean, {
		nullable: true,
		description: 'Mint only: mutual TLS on the RPC; when never set, on if CA, certificate and key are all set',
	})
	mtls?: boolean;

	@Field(() => String, {nullable: true, description: 'Mint only: public URL'})
	api?: string;

	@Field(() => String, {nullable: true, description: 'Mint only: sqlite file path or postgres URL'})
	database?: string;

	@Field(() => String, {nullable: true, description: 'Mint only: CA certificate of a postgres server'})
	database_ca?: string;

	@Field(() => String, {nullable: true, description: 'Mint only: postgres client certificate'})
	database_cert?: string;

	@Field(() => String, {nullable: true, description: 'Mint only: postgres client key'})
	database_key?: string;

	@Field(() => String, {nullable: true, description: 'cdk only: metrics URL'})
	metrics?: string;
}
