/* Core Dependencies */
import {Injectable} from '@nestjs/common';
import {InjectRepository} from '@nestjs/typeorm';
/* Vendor Dependencies */
import {Raw, Repository} from 'typeorm';
import * as bcrypt from 'bcrypt';
import {DateTime} from 'luxon';
/* Local Dependencies */
import {User} from './user.entity.js';
import {requireId} from './user.helpers.js';
import {UserRole} from './user.enums.js';
import {UserSessionService} from './user-session.service.js';

@Injectable()
export class UserService {
	constructor(
		@InjectRepository(User)
		private userRepository: Repository<User>,
		private readonly userSessionService: UserSessionService,
	) {}

	/**
	 * Get a user by name (enforced uniqueness)
	 * @param {string} name - The name of the user
	 * @returns {Promise<User>} The user
	 */
	public async getUserByName(name: string): Promise<User | null> {
		return this.userRepository.findOne({where: {name}});
	}

	/**
	 * Get a user by id
	 * @param {string} id - The id of the user
	 * @returns {Promise<User>} The user
	 */
	public async getUserById(id: string): Promise<User | null> {
		return this.userRepository.findOne({where: {id}});
	}

	/**
	 * Get all users
	 * @returns {Promise<User[]>} The users
	 */
	public async getUsers(): Promise<User[]> {
		return this.userRepository.find();
	}

	/**
	 * Get a user by their Telegram chat ID
	 * @param {string} chat_id - The Telegram chat ID
	 * @returns {Promise<User | null>} The user, or null
	 */
	public async getUserByTelegramChatId(chat_id: string): Promise<User | null> {
		return this.userRepository.findOne({where: {telegram_chat_id: chat_id, active: true}});
	}

	/**
	 * Get all active users with a linked Telegram chat ID
	 * @returns {Promise<User[]>} Users with telegram_chat_id set
	 */
	public async getUsersWithTelegramChatId(): Promise<User[]> {
		return this.userRepository
			.createQueryBuilder('user')
			.where('user.active = :active', {active: true})
			.andWhere('user.telegram_chat_id IS NOT NULL')
			.getMany();
	}

	/**
	 * Check if the first user is the admin
	 * @returns {Promise<boolean>} Whether the first user is the admin
	 */
	public async getUserCount(): Promise<number> {
		return await this.userRepository.count();
	}

	/**
	 * Validate a password
	 * @param {User} user - The user
	 * @param {string} password - The password
	 * @returns {Promise<boolean>} Whether the password is valid
	 */
	public async validatePassword(user: User, password: string): Promise<boolean> {
		return bcrypt.compare(password, user.password_hash);
	}

	/**
	 * Create a user
	 * @param {string} name - The name of the user
	 * @param {string} password - The password of the user
	 * @returns {Promise<User>} The created user
	 */
	public async createUser(name: string, password: string, role: UserRole, label: string | null = null): Promise<User> {
		const password_hash = await bcrypt.hash(password, 10);
		const created_at = Math.floor(DateTime.now().toSeconds());
		const user = this.userRepository.create({
			name,
			password_hash,
			role,
			label,
			created_at,
		});
		return this.userRepository.save(user);
	}

	/** Write only the edited fields so concurrent profile changes preserve deactivation. */
	public async updateUser(id: string, update: Partial<User>, password?: string): Promise<User> {
		requireId(id, 'user_id');
		const {id: _id, ...changes} = update;
		if (password) changes.password_hash = await bcrypt.hash(password, 10);
		if (changes.active === true) {
			await this.activateUser(id, {...changes, active: true});
		} else if (Object.values(changes).some((value) => value !== undefined)) {
			const result = await this.userRepository.update(id, changes);
			if (result.affected !== 1) throw new Error('User not found');
			if (changes.active === false) await this.userSessionService.endInactiveUserSessions(id);
		}
		const user = await this.getUserById(id);
		if (!user) throw new Error('User not found');
		return user;
	}

	/** Recheck in the write because deactivation can start after session cleanup. */
	private async activateUser(id: string, changes: Partial<User> & {active: true}): Promise<void> {
		await this.userSessionService.endInactiveUserSessions(id);
		const active = Raw(
			(alias) => `(${alias} = 1 OR NOT EXISTS (
				SELECT 1 FROM "user_sessions" WHERE "user_id" = :user_id AND "ended_at" IS NULL AND "expires_at" > :now
			))`,
			{user_id: id, now: DateTime.now().toUnixInteger()},
		);
		const result = await this.userRepository.update({id, active}, changes);
		if (result.affected !== 1) throw new Error('Account missing or deactivation in progress. Reload before retrying activation');
	}

	/**
	 * Delete a user by id
	 * @param {string} id - The id of the user to delete
	 * @returns {Promise<void>} Promise that resolves when user is deleted
	 */
	public async deleteUser(id: string): Promise<void> {
		const user = await this.getUserById(id);
		if (!user) throw new Error('User not found');
		await this.userRepository.remove(user);
	}
}
