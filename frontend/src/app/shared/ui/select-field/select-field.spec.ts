import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SelectField, type SelectOption } from './select-field';

const OPTIONS: SelectOption[] = [
  { value: 'MEMBER', label: 'Member' },
  { value: 'ADMIN', label: 'Admin' },
];

@Component({
  imports: [SelectField],
  template: `
    <wn-select-field
      id="role"
      label="Role"
      hint="What they may do"
      [options]="options"
      [value]="value()"
      [disabled]="disabled()"
      [errorMessage]="errorMessage()"
      (valueChange)="value.set($event)"
    />
  `,
})
class SelectFieldHost {
  readonly options = OPTIONS;
  readonly value = signal('MEMBER');
  readonly disabled = signal(false);
  readonly errorMessage = signal<string | null>(null);
}

describe('SelectField', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [SelectFieldHost] }).compileComponents();
  });

  function setUp() {
    const fixture = TestBed.createComponent(SelectFieldHost);
    fixture.detectChanges();

    const label = fixture.nativeElement.querySelector('label') as HTMLLabelElement;
    const select = fixture.nativeElement.querySelector('select') as HTMLSelectElement;
    return { fixture, label, select };
  }

  it('associates its label with the select and renders every option', () => {
    const { label, select } = setUp();

    expect(label.getAttribute('for')).toBe('role');
    expect(label.textContent).toContain('Role');
    expect(select.id).toBe('role');
    expect(Array.from(select.options).map((option) => option.value)).toEqual(['MEMBER', 'ADMIN']);
    expect(Array.from(select.options).map((option) => option.textContent?.trim())).toEqual([
      'Member',
      'Admin',
    ]);
  });

  it('selects the current value', () => {
    const { select } = setUp();

    expect(select.value).toBe('MEMBER');
  });

  it('emits the chosen value', () => {
    const { fixture, select } = setUp();

    select.value = 'ADMIN';
    select.dispatchEvent(new Event('change'));

    expect(fixture.componentInstance.value()).toBe('ADMIN');
  });

  it('restores the controlled value after a rejected change', async () => {
    const { fixture, select } = setUp();

    // The parent accepts the interaction, renders it, then rolls it back when
    // the API refuses, which is what the role change does.
    select.value = 'ADMIN';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    fixture.componentInstance.value.set('MEMBER');
    fixture.detectChanges();
    await fixture.whenRenderingDone();

    expect(select.value).toBe('MEMBER');
  });

  it('renders the hint and points aria-describedby at it', () => {
    const { select } = setUp();
    const hint = document.getElementById('role-hint');

    expect(hint?.textContent).toContain('What they may do');
    expect(select.getAttribute('aria-describedby')).toBe('role-hint');
  });

  it('renders an error with role=alert and marks the select invalid', () => {
    const { fixture, select } = setUp();

    fixture.componentInstance.errorMessage.set('Choose a role.');
    fixture.detectChanges();

    const error = document.getElementById('role-error');
    expect(error?.textContent).toContain('Choose a role.');
    expect(error?.getAttribute('role')).toBe('alert');
    expect(select.getAttribute('aria-invalid')).toBe('true');
    expect(select.getAttribute('aria-describedby')).toBe('role-hint role-error');
  });

  it('disables the native select', () => {
    const { fixture, select } = setUp();

    fixture.componentInstance.disabled.set(true);
    fixture.detectChanges();

    expect(select.disabled).toBe(true);
  });
});
