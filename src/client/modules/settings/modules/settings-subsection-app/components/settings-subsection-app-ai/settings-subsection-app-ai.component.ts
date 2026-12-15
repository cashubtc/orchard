/* Core Dependencies */
import {ChangeDetectionStrategy, Component, DestroyRef, input, output, inject, effect, signal, computed} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {FormGroup} from '@angular/forms';
/* Vendor Dependencies */
import {MatDialog} from '@angular/material/dialog';
/* Application Dependencies */
import {AiService} from '@client/modules/ai/services/ai/ai.service';
import {DeviceType} from '@client/modules/layout/types/device.types';
import {AiHealth} from '@client/modules/ai/classes/ai-health.class';
import {AiAgent} from '@client/modules/ai/classes/ai-agent.class';
import {AiModel} from '@client/modules/ai/classes/ai-model.class';
import {AiAgentTool} from '@client/modules/ai/classes/ai-agent-tool.class';
import {buildToolSummary} from '@client/modules/ai/helpers/ai-tool-summary.helper';
import {SettingDeviceService} from '@client/modules/settings/services/setting-device/setting-device.service';
import {FormPanelService} from '@client/modules/form/services/form-panel/form-panel.service';
import {ParsedAppSettings} from '@client/modules/settings/types/setting-app.types';
import {AiFavorites} from '@client/modules/cache/services/local-storage/local-storage.types';
import {Config} from '@client/modules/config/types/config';
/* Native Dependencies */
import {ToolSummary, AgentFormMode} from '@client/modules/settings/modules/settings-subsection-app/types/settings-subsection-app.types';
import {SettingsSubsectionAppAiAgentFormComponent} from '@client/modules/settings/modules/settings-subsection-app/components/settings-subsection-app-ai-agent-form/settings-subsection-app-ai-agent-form.component';
import {SettingsSubsectionAppAiJobDialogComponent} from '@client/modules/settings/modules/settings-subsection-app/components/settings-subsection-app-ai-job-dialog/settings-subsection-app-ai-job-dialog.component';
import {SettingsSubsectionAppAiJobExecuteComponent} from '@client/modules/settings/modules/settings-subsection-app/components/settings-subsection-app-ai-job-execute/settings-subsection-app-ai-job-execute.component';
/* Shared Dependencies */
import {AgentKey} from '@shared/generated.types';

@Component({
	selector: 'orc-settings-subsection-app-ai',
	standalone: false,
	templateUrl: './settings-subsection-app-ai.component.html',
	styleUrl: './settings-subsection-app-ai.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsSubsectionAppAiComponent {
	private readonly aiService = inject(AiService);
	private readonly settingDeviceService = inject(SettingDeviceService);
	private readonly formPanelService = inject(FormPanelService);
	private readonly dialog = inject(MatDialog);
	private readonly destroyRef = inject(DestroyRef);

	public ai_enabled = input.required<boolean>();
	public app_settings = input<ParsedAppSettings | null>(null);
	public config = input<Config | null>(null);
	public form_group_ai = input.required<FormGroup>();
	public form_group_messaging = input.required<FormGroup>();
	public agents = input<Map<string, AiAgent>>(new Map());
	public agent_form_groups = input<Map<string, FormGroup>>(new Map());
	public device_type = input.required<DeviceType>();

	public update = output<void>();
	public submit = output<{form: FormGroup; control: string}>();
	public cancel = output<{form: FormGroup; control: string}>();
	public requestAgentForms = output<AiAgent[]>();
	public saveAgent = output<{id: string; values: Record<string, unknown>}>();
	public createAgent = output<{values: Record<string, unknown>}>();
	public deleteAgent = output<{id: string}>();

	public ai_health = signal<AiHealth | null>(null);
	public ai_models = signal<AiModel[] | null>(null);
	public ai_agent_tools = signal<AiAgentTool[]>([]);
	public ai_favorites = signal<AiFavorites>({ollama: [], openrouter: []});
	public loading_health = signal<boolean>(false);
	public loading_agents = signal<boolean>(false);

	private previous_ollama_api: string | null = null;
	private previous_openrouter_key: string | null = null;

	public readonly groundskeeper = computed<AiAgent | null>(() => {
		for (const agent of this.agents().values()) {
			if (agent.agent_key === AgentKey.Groundskeeper) return agent;
		}
		return null;
	});

	public readonly agent_jobs = computed<AiAgent[]>(() => {
		return Array.from(this.agents().values()).filter((agent) => agent.agent_key !== AgentKey.Groundskeeper);
	});

	public readonly groundskeeper_form = computed<FormGroup | null>(() => {
		const agent = this.groundskeeper();
		if (!agent) return null;
		return this.agent_form_groups().get(agent.id) ?? null;
	});

	public readonly tool_summaries = computed<Map<string, ToolSummary[]>>(() => {
		const agents = this.agents();
		const tools = this.ai_agent_tools();
		const settings = this.app_settings();
		const config = this.config();
		const result = new Map<string, ToolSummary[]>();
		for (const agent of agents.values()) {
			result.set(agent.id, buildToolSummary(agent, tools, settings, config));
		}
		return result;
	});

	public readonly groundskeeper_tool_summary = computed<ToolSummary[]>(() => {
		const gk = this.groundskeeper();
		if (!gk) return [];
		return this.tool_summaries().get(gk.id) ?? [];
	});

	private initialized_health: boolean = false;
	private initialized_agents: boolean = false;
	private set_vendor: string | undefined;

	constructor() {
		effect(() => {
			const ai_enabled = this.ai_enabled();
			if (ai_enabled && !this.initialized_agents) this.getAiDatas();
			if (ai_enabled && !this.initialized_health) this.getAiHealth();
		});
		effect(() => {
			const ai_vendor = this.app_settings()?.ai_vendor?.value;
			if (ai_vendor === this.set_vendor) return;
			this.set_vendor = ai_vendor;
			if (!ai_vendor || ai_vendor === '') return;
			this.getAiModels();
		});
		effect(() => {
			const ai_ollama_api = this.app_settings()?.ai_ollama_api?.value ?? null;
			const ai_openrouter_key = this.app_settings()?.ai_openrouter_key?.value ?? null;
			const ollama_changed = ai_ollama_api !== this.previous_ollama_api;
			const openrouter_changed = ai_openrouter_key !== this.previous_openrouter_key;

			if (ollama_changed || openrouter_changed) {
				this.previous_ollama_api = ai_ollama_api;
				this.previous_openrouter_key = ai_openrouter_key;
				this.ai_health.set(null);
			}
		});
	}

	private getAiHealth(): void {
		this.initialized_health = true;
		this.loading_health.set(true);
		this.aiService
			.getAiHealth()
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: (health: AiHealth) => {
					this.ai_health.set(health);
					this.loading_health.set(false);
				},
				error: () => {
					this.ai_health.set(new AiHealth({status: false, vendor: this.app_settings()?.ai_vendor?.value ?? '', message: null}));
					this.loading_health.set(false);
				},
			});
	}

	private getAiDatas(): void {
		this.getAiAgents();
		this.getAiAgentTools();
		this.getAiModels();
		this.ai_favorites.set(this.settingDeviceService.getAiFavorites());
	}

	private getAiAgents(): void {
		this.initialized_agents = true;
		this.loading_agents.set(true);
		this.aiService
			.getAiAgents()
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: (agents: AiAgent[]) => {
					this.requestAgentForms.emit(agents);
					this.loading_agents.set(false);
				},
				error: () => {
					this.loading_agents.set(false);
				},
			});
	}

	private getAiModels(): void {
		this.aiService
			.getAiModels()
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: (models: AiModel[]) => this.ai_models.set(models),
				error: () => this.ai_models.set([]),
			});
	}

	private getAiAgentTools(): void {
		this.aiService
			.loadAiAgentTools()
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: (tools: AiAgentTool[]) => this.ai_agent_tools.set(tools),
				error: () => this.ai_agent_tools.set([]),
			});
	}

	public onTestConnection(): void {
		this.getAiHealth();
	}

	/** Persists updated AI model favorites to local storage */
	public onFavoritesChange(favorites: AiFavorites): void {
		this.ai_favorites.set(favorites);
		this.settingDeviceService.setAiFavorites(favorites);
	}

	/** Opens the settings panel for the agent */
	public onOpenAgentSettings(event: {id: string; fullscreen_system_message?: boolean}, mode: AgentFormMode): void {
		const agent = this.agents().get(event.id) ?? null;
		const ref = this.formPanelService.open(SettingsSubsectionAppAiAgentFormComponent, {
			data: {
				mode: mode,
				agent: agent,
				models: this.ai_models(),
				tools: this.ai_agent_tools(),
				device_type: this.device_type(),
				vendor: this.app_settings()?.ai_vendor?.value ?? 'ollama',
				favorites: this.ai_favorites(),
				fullscreen_system_message: event.fullscreen_system_message ?? false,
				app_settings: this.app_settings(),
				config: this.config(),
			},
		});
		ref.afterClosed()
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe((result) => {
				if (!result) return;
				if (result.mode === 'jobcreate') {
					this.createAgent.emit({values: result.values});
				} else {
					this.saveAgent.emit({id: result.id, values: result.values});
				}
			});
	}

	public onExecuteJob(event: {id: string}): void {
		const agent = this.agents().get(event.id);
		if (!agent) return;
		this.formPanelService.open(SettingsSubsectionAppAiJobExecuteComponent, {
			data: {id: agent.id, name: agent.name},
		});
	}

	public onDeleteJob(event: {id: string}): void {
		const agent = this.agents().get(event.id);
		if (!agent) return;
		const dialog_ref = this.dialog.open(SettingsSubsectionAppAiJobDialogComponent, {
			data: {name: agent.name},
		});
		dialog_ref
			.afterClosed()
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe((confirmed) => {
				if (confirmed !== true) return;
				this.deleteAgent.emit({id: agent.id});
			});
	}
}
