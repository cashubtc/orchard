/* Core Dependencies */
import {ChangeDetectionStrategy, Component, OnInit, OnDestroy, signal} from '@angular/core';
import {ActivatedRoute, Router} from '@angular/router';
import {FormGroup, FormControl, Validators, ValidationErrors} from '@angular/forms';
import {BreakpointObserver, Breakpoints} from '@angular/cdk/layout';
/* Vendor Dependencies */
import {Subscription} from 'rxjs';
/* Application Dependencies */
import {SettingDeviceService} from '@client/modules/settings/services/setting-device/setting-device.service';
import {ThemeType} from '@client/modules/cache/services/local-storage/local-storage.types';
import {OrchardErrors} from '@client/modules/error/classes/error.class';
import {hasOrchardError} from '@client/modules/error/helpers/error.helpers';
import {passwordMatch} from '@client/modules/form/validators/password-match';
import {DeviceType} from '@client/modules/layout/types/device.types';
/* Native Dependencies */
import {AuthService} from '@client/modules/auth/services/auth/auth.service';
import {SignupControl} from '@client/modules/auth/modules/auth-subsection-signup/types/signup-control.type';
/* Shared Dependencies */
import {OrchardErrorCode} from '@shared/generated.types';

@Component({
	selector: 'orc-auth-subsection-signup',
	standalone: false,
	templateUrl: './auth-subsection-signup.component.html',
	styleUrl: './auth-subsection-signup.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthSubsectionSignupComponent implements OnInit, OnDestroy {
	public show_surface: boolean = false;

	public device_type = signal<DeviceType>('desktop');

	private subscriptions: Subscription = new Subscription();

	public form_signup: FormGroup = new FormGroup({
		key: new FormControl(null, [Validators.required]),
		name: new FormControl(null, [Validators.required, Validators.maxLength(50)]),
		password: new FormControl(null, [Validators.required, Validators.minLength(6), Validators.maxLength(100)]),
		password_confirm: new FormControl(null, [Validators.required, passwordMatch('password')]),
	});
	public errors: Record<SignupControl, string | null> = {
		key: null,
		name: null,
		password: null,
		password_confirm: null,
	};

	constructor(
		private readonly authService: AuthService,
		private readonly settingDeviceService: SettingDeviceService,
		private readonly breakpointObserver: BreakpointObserver,
		private readonly router: Router,
		private route: ActivatedRoute,
	) {
		this.route.params.subscribe((params) => {
			const key = params['key'];
			if (key) this.form_signup.get('key')?.setValue(key);
		});
		this.form_signup.valueChanges.subscribe(() => {
			this.validateForm();
		});
	}

	public ngOnInit(): void {
		this.subscriptions.add(this.getBreakpointSubscription());
		const theme = this.settingDeviceService.getTheme();
		this.show_surface = theme === ThemeType.LIGHT_MODE;
	}

	public getBreakpointSubscription(): Subscription {
		return this.breakpointObserver.observe([Breakpoints.XSmall, Breakpoints.Small, Breakpoints.Medium]).subscribe((result) => {
			if (result.breakpoints[Breakpoints.XSmall]) {
				this.device_type.set('mobile');
			} else if (result.breakpoints[Breakpoints.Small] || result.breakpoints[Breakpoints.Medium]) {
				this.device_type.set('tablet');
			} else {
				this.device_type.set('desktop');
			}
		});
	}

	private validateForm(): void {
		if (!this.form_signup.invalid) return;
		Object.keys(this.errors).forEach((control_name) => {
			this.validateFormControl(control_name as SignupControl);
		});
	}

	private validateFormControl(control_name: SignupControl): void {
		const control = this.form_signup.get(control_name);
		if (!control) return;
		const should_show_error = control?.invalid && (control?.dirty || control?.touched);
		if (should_show_error) this.updateError(control_name, control.errors);
	}

	private updateError(control_name: SignupControl, error: ValidationErrors | null): void {
		if (error?.['required']) this.errors[control_name] = 'Required';
		if (error?.['password_mismatch']) this.errors[control_name] = 'Password mismatch';
		if (error?.['minlength']) this.errors[control_name] = `Minimum length is ${error['minlength'].requiredLength} characters`;
		if (error?.['maxlength']) this.errors[control_name] = `Maximum length is ${error['maxlength'].requiredLength} characters`;
		if (error?.['invite_key']) this.errors[control_name] = 'Invalid invite key';
		if (error?.['unique_username']) this.errors[control_name] = 'Username already exists';
	}

	public onControlCancel(control_name: string): void {
		if (!control_name) return;
		this.form_signup.get(control_name)?.markAsPristine();
		this.form_signup.get(control_name)?.markAsUntouched();
		this.form_signup.get(control_name)?.setErrors(null);
		this.form_signup.get(control_name)?.setValue(null);
	}

	public onBlur(): void {
		this.validateForm();
	}

	public onSubmit(): void {
		this.form_signup.markAllAsTouched();
		this.validateForm();
		if (this.form_signup.invalid) return;
		this.authService.signup(this.form_signup.value.key, this.form_signup.value.name, this.form_signup.value.password).subscribe({
			next: () => {
				this.router.navigate(['/']);
			},
			error: (error) => {
				this.errorControl(error);
			},
		});
	}

	private errorControl(error: string | OrchardErrors): void {
		const has_invite_key_error = hasOrchardError(error, OrchardErrorCode.InviteInvalidError);
		if (has_invite_key_error) {
			this.form_signup.get('key')?.setErrors({invite_key: true});
		}
		const has_unique_username_error = hasOrchardError(error, OrchardErrorCode.UniqueUsernameError);
		if (has_unique_username_error) {
			this.form_signup.get('name')?.setErrors({unique_username: true});
		}
		this.validateForm();
	}

	public ngOnDestroy(): void {
		this.subscriptions.unsubscribe();
	}
}
