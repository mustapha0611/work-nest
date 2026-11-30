import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

export interface SelectOption {
  value: string;
  label: string;
}

/**
 * A labelled native `<select>`.
 *
 * The primitive is deliberately value/output rather than a `ControlValueAccessor`:
 * every current use is a small, local choice (a role in a table row) where a form
 * group would add ceremony without buying validation. The native element keeps
 * keyboard behaviour, screen-reader semantics and form submission for free.
 *
 * @example
 * <wn-select-field
 *   id="role-alice"
 *   label="Role for Alice"
 *   [options]="roleOptions()"
 *   [value]="member.role"
 *   (valueChange)="changeRole(member, $event)"
 * />
 */
@Component({
  selector: 'wn-select-field',
  templateUrl: './select-field.html',
  styleUrl: './select-field.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SelectField {
  readonly id = input.required<string>();
  readonly label = input.required<string>();
  readonly options = input.required<readonly SelectOption[]>();
  readonly value = input<string>('');
  readonly hint = input<string | null>(null);
  readonly errorMessage = input<string | null>(null);
  readonly disabled = input(false);

  readonly valueChange = output<string>();

  protected readonly describedBy = computed(() => {
    const ids: string[] = [];

    if (this.hint()) {
      ids.push(`${this.id()}-hint`);
    }

    if (this.errorMessage()) {
      ids.push(`${this.id()}-error`);
    }

    return ids.length > 0 ? ids.join(' ') : null;
  });

  protected handleChange(event: Event): void {
    const target = event.target;

    if (target instanceof HTMLSelectElement) {
      this.valueChange.emit(target.value);
    }
  }
}
