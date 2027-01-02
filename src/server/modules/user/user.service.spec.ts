/* Core Dependencies */
import {Test, TestingModule} from '@nestjs/testing';
/* Vendor Dependencies */
import {getRepositoryToken, TypeOrmModule} from '@nestjs/typeorm';
import {expect} from '@jest/globals';
import {DataSource} from 'typeorm';
/* Application Dependencies */
import {migratedDatabase} from '#server/test/database';
/* Local Dependencies */
import type {UserService as UserServiceType} from './user.service.js';
import {User} from './user.entity.js';
import {UserSession} from './user-session.entity.js';
import {UserRole} from './user.enums.js';

// unstable_mockModule has no automock equivalent, so the surface the service uses is
// stubbed explicitly.
jest.unstable_mockModule('bcrypt', () => {
	const mock = {compare: jest.fn(), hash: jest.fn()};
	return {...mock, default: mock};
});

const bcrypt = (await import('bcrypt')) as any;
const {UserService} = await import('./user.service.js');
const {UserSessionService} = await import('./user-session.service.js');

describe('UserService', () => {
	let userService: UserServiceType;
	let mockRepository: any;

	beforeEach(async () => {
		mockRepository = {
			findOne: jest.fn(),
			find: jest.fn(),
			count: jest.fn(),
			create: jest.fn(),
			save: jest.fn(),
			update: jest.fn().mockResolvedValue({affected: 1}),
		};

		const module: TestingModule = await Test.createTestingModule({
			providers: [
				UserService,
				{provide: UserSessionService, useValue: {endInactiveUserSessions: jest.fn()}},
				{provide: getRepositoryToken(User), useValue: mockRepository},
			],
		}).compile();

		userService = module.get(UserService);
	});

	it('should be defined', () => {
		expect(userService).toBeDefined();
	});

	describe('getUserByName', () => {
		it('returns user when found', async () => {
			const mock_user = {id: '1', name: 'Admin', role: UserRole.ADMIN} as User;
			mockRepository.findOne.mockResolvedValue(mock_user);
			const user = await userService.getUserByName('Admin');
			expect(user).toBeDefined();
			expect(user.name).toBe('Admin');
			expect(mockRepository.findOne).toHaveBeenCalledWith({where: {name: 'Admin'}});
		});

		it('returns null when user not found', async () => {
			mockRepository.findOne.mockResolvedValue(null);
			const user = await userService.getUserByName('NonExistent');
			expect(user).toBeNull();
		});
	});

	describe('getUserById', () => {
		it('returns user when found', async () => {
			const mock_user = {id: '123', name: 'TestUser', role: UserRole.READER} as User;
			mockRepository.findOne.mockResolvedValue(mock_user);
			const user = await userService.getUserById('123');
			expect(user).toBeDefined();
			expect(user.id).toBe('123');
			expect(mockRepository.findOne).toHaveBeenCalledWith({where: {id: '123'}});
		});

		it('returns null when user not found', async () => {
			mockRepository.findOne.mockResolvedValue(null);
			const user = await userService.getUserById('999');
			expect(user).toBeNull();
		});
	});

	describe('getUsers', () => {
		it('returns all users', async () => {
			const mock_users = [
				{id: '1', name: 'Admin', role: UserRole.ADMIN} as User,
				{id: '2', name: 'User1', role: UserRole.READER} as User,
			];
			mockRepository.find.mockResolvedValue(mock_users);
			const users = await userService.getUsers();
			expect(users).toHaveLength(2);
			expect(users[0].name).toBe('Admin');
			expect(users[1].name).toBe('User1');
		});

		it('returns empty array when no users', async () => {
			mockRepository.find.mockResolvedValue([]);
			const users = await userService.getUsers();
			expect(users).toHaveLength(0);
		});
	});

	describe('getUserCount', () => {
		it('returns correct count', async () => {
			mockRepository.count.mockResolvedValue(5);
			const count = await userService.getUserCount();
			expect(count).toBe(5);
		});

		it('returns 0 when no users', async () => {
			mockRepository.count.mockResolvedValue(0);
			const count = await userService.getUserCount();
			expect(count).toBe(0);
		});
	});

	describe('validatePassword', () => {
		it('returns true when password matches', async () => {
			const mock_user = {id: '1', name: 'Admin', password_hash: 'hashed'} as User;
			(bcrypt.compare as jest.Mock).mockResolvedValue(true);
			const is_valid = await userService.validatePassword(mock_user, 'password123');
			expect(is_valid).toBe(true);
			expect(bcrypt.compare).toHaveBeenCalledWith('password123', 'hashed');
		});

		it('returns false when password does not match', async () => {
			const mock_user = {id: '1', name: 'Admin', password_hash: 'hashed'} as User;
			(bcrypt.compare as jest.Mock).mockResolvedValue(false);
			const is_valid = await userService.validatePassword(mock_user, 'wrong_password');
			expect(is_valid).toBe(false);
		});
	});

	describe('createUser', () => {
		it('creates first user as admin', async () => {
			mockRepository.count.mockResolvedValue(0);
			(bcrypt.hash as jest.Mock).mockResolvedValue('hashed_password');
			const mock_created_user = {name: 'Admin', password_hash: 'hashed_password', role: UserRole.ADMIN};
			mockRepository.create.mockReturnValue(mock_created_user);
			mockRepository.save.mockResolvedValue({...mock_created_user, id: '1'});

			const user = await userService.createUser('Admin', 'password123', UserRole.ADMIN);

			expect(bcrypt.hash).toHaveBeenCalledWith('password123', 10);
			expect(mockRepository.create).toHaveBeenCalledWith({
				name: 'Admin',
				password_hash: 'hashed_password',
				role: UserRole.ADMIN,
				label: null,
				created_at: expect.any(Number),
			});
			expect(user.id).toBe('1');
			expect(user.role).toBe(UserRole.ADMIN);
		});

		it('creates subsequent users as members', async () => {
			mockRepository.count.mockResolvedValue(1);
			(bcrypt.hash as jest.Mock).mockResolvedValue('hashed_password');
			const mock_created_user = {name: 'User1', password_hash: 'hashed_password', role: UserRole.READER};
			mockRepository.create.mockReturnValue(mock_created_user);
			mockRepository.save.mockResolvedValue({...mock_created_user, id: '2'});

			const user = await userService.createUser('User1', 'password456', UserRole.READER);

			expect(mockRepository.create).toHaveBeenCalledWith({
				name: 'User1',
				password_hash: 'hashed_password',
				role: UserRole.READER,
				label: null,
				created_at: expect.any(Number),
			});
			expect(user.role).toBe(UserRole.READER);
		});
	});

	describe('updateUser', () => {
		it('updates user without password change', async () => {
			const existing_user = {id: '1', name: 'OldName', role: UserRole.READER} as User;
			mockRepository.findOne.mockResolvedValue({...existing_user, name: 'NewName'});

			const updated = await userService.updateUser('1', {name: 'NewName'});

			expect(updated.name).toBe('NewName');
			expect(mockRepository.update).toHaveBeenCalledWith('1', {name: 'NewName'});
		});

		it('updates user with password change', async () => {
			const existing_user = {id: '1', name: 'Admin', role: UserRole.ADMIN} as User;
			(bcrypt.hash as jest.Mock).mockResolvedValue('new_hashed_password');
			mockRepository.findOne.mockResolvedValue({
				...existing_user,
				password_hash: 'new_hashed_password',
			});

			const updated = await userService.updateUser('1', {}, 'new_password');

			expect(bcrypt.hash).toHaveBeenCalledWith('new_password', 10);
			expect(mockRepository.update).toHaveBeenCalledWith('1', {
				password_hash: 'new_hashed_password',
			});
			expect(updated.password_hash).toBe('new_hashed_password');
		});

		it('throws error when user not found', async () => {
			mockRepository.update.mockResolvedValue({affected: 0});

			await expect(userService.updateUser('999', {name: 'NewName'})).rejects.toThrow('User not found');
		});
	});
});

describe('UserService against the migrated database', () => {
	let module: TestingModule;
	let userService: UserServiceType;
	let data_source: DataSource;
	let user: User;
	let sessions: () => Promise<UserSession[]>;

	beforeEach(async () => {
		(bcrypt.hash as jest.Mock).mockResolvedValue('hashed_password');
		module = await Test.createTestingModule({
			imports: [migratedDatabase([User, UserSession]), TypeOrmModule.forFeature([User, UserSession])],
			providers: [UserService, UserSessionService],
		}).compile();
		userService = module.get(UserService);
		data_source = module.get(DataSource);
		user = await userService.createUser('Reader', 'password', UserRole.READER);
		sessions = () => data_source.getRepository(UserSession).find({where: {user_id: user.id}});
	});

	afterEach(async () => {
		await module.close();
	});

	describe('deleteUser', () => {
		it('deletes the user with its live and ended sessions', async () => {
			const signed_out = await module.get(UserSessionService).startSession(user, Math.floor(Date.now() / 1000) + 3600);
			await module.get(UserSessionService).signOut(signed_out.id, user.id);
			await module.get(UserSessionService).startSession(user, Math.floor(Date.now() / 1000) + 3600);

			await userService.deleteUser(user.id);

			expect(await userService.getUserById(user.id)).toBeNull();
			expect(await sessions()).toEqual([]);
		});

		it('keeps the sessions when the user cannot be deleted', async () => {
			const session = await module.get(UserSessionService).startSession(user, Math.floor(Date.now() / 1000) + 3600);
			await data_source.query(`INSERT INTO "invites" ("id", "token", "created_at", "created_by_id") VALUES ('i1', 'token', 100, ?)`, [
				user.id,
			]);

			await expect(userService.deleteUser(user.id)).rejects.toThrow(/FOREIGN KEY constraint failed/);

			expect(await sessions()).toEqual([expect.objectContaining({id: session.id, ended_at: null})]);
		});
	});
});
