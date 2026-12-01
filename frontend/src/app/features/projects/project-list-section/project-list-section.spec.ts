import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import type { ProjectSummary } from '../../../core/projects/project.models';
import { ProjectService } from '../../../core/projects/project.service';
import type { WorkspaceRole } from '../../../core/workspaces/workspace.models';
import { ProjectListSection } from './project-list-section';

const PROJECT: ProjectSummary = {
  id: 'project-1',
  name: 'Website redesign',
  description: 'Q1 launch',
  status: 'ACTIVE',
  archivedAt: null,
  createdAt: '2026-12-01T09:00:00.000Z',
  updatedAt: '2026-12-01T09:00:00.000Z',
};

const ARCHIVED: ProjectSummary = {
  ...PROJECT,
  id: 'project-2',
  name: 'Old initiative',
  status: 'ARCHIVED',
  archivedAt: '2026-12-02T09:00:00.000Z',
};

describe('ProjectListSection', () => {
  let list: ReturnType<typeof vi.fn>;
  let create: ReturnType<typeof vi.fn>;
  let archive: ReturnType<typeof vi.fn>;
  let restore: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    list = vi.fn(() => of([PROJECT]));
    create = vi.fn(() => of(PROJECT));
    archive = vi.fn(() => of({ ...PROJECT, status: 'ARCHIVED' }));
    restore = vi.fn(() => of(PROJECT));

    await TestBed.configureTestingModule({
      imports: [ProjectListSection],
      providers: [
        provideRouter([]),
        {
          provide: ProjectService,
          useValue: { list, create, archive, restore },
        },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function createSection(role: WorkspaceRole): ComponentFixture<ProjectListSection> {
    const fixture = TestBed.createComponent(ProjectListSection);
    fixture.componentRef.setInput('workspaceId', 'ws-1');
    fixture.componentRef.setInput('callerRole', role);
    fixture.detectChanges();
    return fixture;
  }

  function text(fixture: ComponentFixture<ProjectListSection>): string {
    return fixture.nativeElement.textContent as string;
  }

  function button(fixture: ComponentFixture<ProjectListSection>, label: string): HTMLButtonElement {
    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    ) as HTMLButtonElement[];
    const match = buttons.find((candidate) => candidate.textContent?.trim() === label);

    if (!match) {
      throw new Error(`No button labelled "${label}"`);
    }

    return match;
  }

  it('lists projects with a link to the detail route', () => {
    const fixture = createSection('OWNER');

    expect(text(fixture)).toContain('Website redesign');
    expect(text(fixture)).toContain('Q1 launch');

    const link = fixture.nativeElement.querySelector('.project__name') as HTMLAnchorElement;

    expect(link.getAttribute('href')).toBe('/workspaces/ws-1/projects/project-1');
  });

  it('hides the create form and actions from a MEMBER', () => {
    const fixture = createSection('MEMBER');

    expect(text(fixture)).not.toContain('New project');
    expect(fixture.nativeElement.querySelector('.project-form')).toBeNull();
    expect(fixture.nativeElement.querySelector('.project__actions')).toBeNull();
  });

  it('shows the create form to an ADMIN', () => {
    const fixture = createSection('ADMIN');

    expect(text(fixture)).toContain('New project');
    expect(button(fixture, 'Create project')).toBeTruthy();
  });

  it('reloads with the chosen status filter', () => {
    const fixture = createSection('OWNER');
    const select = fixture.nativeElement.querySelector(
      'select#project-filter',
    ) as HTMLSelectElement;

    select.value = 'archived';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(list).toHaveBeenLastCalledWith('ws-1', 'archived');
  });

  it('creates a project with trimmed values and reloads the active list', () => {
    const fixture = createSection('ADMIN');
    const component = fixture.componentInstance as unknown as {
      form: { setValue: (value: { name: string; description: string }) => void };
    };

    component.form.setValue({ name: '  New project  ', description: '  Detail  ' });
    fixture.detectChanges();

    button(fixture, 'Create project').click();
    fixture.detectChanges();

    expect(create).toHaveBeenCalledWith('ws-1', 'New project', 'Detail');
    expect(list).toHaveBeenLastCalledWith('ws-1', 'active');
  });

  it('asks for confirmation before archiving and then reloads', () => {
    const fixture = createSection('OWNER');

    button(fixture, 'Archive').click();
    fixture.detectChanges();

    expect(text(fixture)).toContain('Archive this project?');

    button(fixture, 'Confirm archive').click();
    fixture.detectChanges();

    expect(archive).toHaveBeenCalledWith('ws-1', 'project-1');
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('restores an archived project after confirmation', () => {
    list.mockReturnValue(of([ARCHIVED]));
    const fixture = createSection('OWNER');

    button(fixture, 'Restore').click();
    fixture.detectChanges();

    button(fixture, 'Confirm restore').click();
    fixture.detectChanges();

    expect(restore).toHaveBeenCalledWith('ws-1', 'project-2');
  });

  it('shows an error state with a retry control', () => {
    list.mockReturnValue(throwError(() => new Error('boom')));
    const fixture = createSection('OWNER');

    expect(text(fixture)).toContain('The API could not complete the request');
    expect(button(fixture, 'Try again')).toBeTruthy();
  });

  it('shows the filter-specific empty message', () => {
    list.mockReturnValue(of([]));
    const fixture = createSection('OWNER');

    expect(text(fixture)).toContain('No active projects yet.');

    const select = fixture.nativeElement.querySelector(
      'select#project-filter',
    ) as HTMLSelectElement;
    select.value = 'archived';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(text(fixture)).toContain('No archived projects.');
  });
});
