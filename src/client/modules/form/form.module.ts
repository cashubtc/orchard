/* Core Dependencies */
import {NgModule} from '@angular/core';
import {CommonModule} from '@angular/common';
import {ReactiveFormsModule} from '@angular/forms';
/* Vendor Dependencies */
import {ScrollingModule} from '@angular/cdk/scrolling';
import {OverlayModule} from '@angular/cdk/overlay';
import {A11yModule} from '@angular/cdk/a11y';
import {PortalModule} from '@angular/cdk/portal';
import {MatFormFieldModule} from '@angular/material/form-field';
import {MatButtonModule} from '@angular/material/button';
import {MatIconModule} from '@angular/material/icon';
import {MatRippleModule} from '@angular/material/core';
import {MatDatepickerModule} from '@angular/material/datepicker';
import {MatListModule} from '@angular/material/list';
import {MatTabsModule} from '@angular/material/tabs';
import {MatSelectModule} from '@angular/material/select';
import {MatCheckboxModule} from '@angular/material/checkbox';
import {MatRadioModule} from '@angular/material/radio';
import {MatDialogModule} from '@angular/material/dialog';
import {MatInputModule} from '@angular/material/input';
/* Native Dependencies */
import {FormAutogrowDirective} from '@client/modules/form/directives/form-autogrow/form-autogrow.directive';
import {FormNumberSeparatorDirective} from './directives/form-number-separator/form-number-separator.directive';
import {FormFieldDynamicComponent} from './components/form-field-dynamic/form-field-dynamic.component';
import {FormArrayAddItemComponent} from './components/form-array-add-item/form-array-add-item.component';
import {FormHelpTextComponent} from './components/form-help-text/form-help-text.component';
import {FormFilterMenuComponent} from './components/form-filter-menu/form-filter-menu.component';
import {FormErrorComponent} from './components/form-error/form-error.component';
import {FormToggleComponent} from './components/form-toggle/form-toggle.component';
import {FormToggleGroupComponent} from './components/form-toggle-group/form-toggle-group.component';
import {FormScrollCalendarComponent} from './components/form-scroll-calendar/form-scroll-calendar.component';
import {FormDaterangeScrollPickerComponent} from './components/form-daterange-scroll-picker/form-daterange-scroll-picker.component';
import {FormMarkdownEditorComponent} from './components/form-markdown-editor/form-markdown-editor.component';
import {FormCronBuilderComponent} from './components/form-cron-builder/form-cron-builder.component';
import {FormKeypadComponent} from './components/form-keypad/form-keypad.component';
import {FormPanelLayoutComponent} from './components/form-panel-layout/form-panel-layout.component';
import {FormPanelPickerComponent} from './components/form-panel-picker/form-panel-picker.component';
import {FormPanelPickerOptionComponent} from './components/form-panel-picker-option/form-panel-picker-option.component';
import {FormPanelEmptyComponent} from './components/form-panel-empty/form-panel-empty.component';
import {FormPanelShellComponent} from './components/form-panel-shell/form-panel-shell.component';

@NgModule({
	declarations: [
		FormAutogrowDirective,
		FormNumberSeparatorDirective,
		FormFieldDynamicComponent,
		FormArrayAddItemComponent,
		FormHelpTextComponent,
		FormFilterMenuComponent,
		FormErrorComponent,
		FormToggleComponent,
		FormToggleGroupComponent,
		FormScrollCalendarComponent,
		FormDaterangeScrollPickerComponent,
		FormMarkdownEditorComponent,
		FormCronBuilderComponent,
		FormKeypadComponent,
		FormPanelLayoutComponent,
		FormPanelPickerComponent,
		FormPanelPickerOptionComponent,
		FormPanelEmptyComponent,
		FormPanelShellComponent,
	],
	imports: [
		CommonModule,
		ReactiveFormsModule,
		ScrollingModule,
		OverlayModule,
		A11yModule,
		PortalModule,
		MatFormFieldModule,
		MatButtonModule,
		MatIconModule,
		MatRippleModule,
		MatDatepickerModule,
		MatListModule,
		MatTabsModule,
		MatSelectModule,
		MatCheckboxModule,
		MatRadioModule,
		MatDialogModule,
		MatInputModule,
	],
	exports: [
		FormAutogrowDirective,
		FormNumberSeparatorDirective,
		FormFieldDynamicComponent,
		FormArrayAddItemComponent,
		FormHelpTextComponent,
		FormFilterMenuComponent,
		FormErrorComponent,
		FormToggleComponent,
		FormToggleGroupComponent,
		FormScrollCalendarComponent,
		FormDaterangeScrollPickerComponent,
		FormMarkdownEditorComponent,
		FormCronBuilderComponent,
		FormKeypadComponent,
		FormPanelLayoutComponent,
		FormPanelPickerComponent,
		FormPanelPickerOptionComponent,
		FormPanelEmptyComponent,
	],
})
export class OrcFormModule {}
