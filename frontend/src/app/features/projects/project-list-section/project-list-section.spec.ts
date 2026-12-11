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
    list = vi.fn(() => of({ projects: [PROJECT], nextCursor: null }));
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

  function hasButton(fixture: ComponentFixture<ProjectListSection>, label: string): boolean {
    return Array.from(fixture.nativeElement.querySelectorAll('button')).some(
      (candidate) => (candidate as HTMLButtonElement).textContent?.trim() === label,
    );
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

    expect(list).toHaveBeenLastCalledWith('ws-1', { status: 'archived', limit: 20 });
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
    expect(list).toHaveBeenLastCalledWith('ws-1', { status: 'active', limit: 20 });
  });

  it('asks for confirmation before archiving and then reloads', () => {
    const fixture = createSection('OWNER');

    button(fixture, 'Archive').click();
    fixture.detectChanges();

    expect(text(fixture)).toContain('Archive this project?');
    expect(
      (fixture.nativeElement.querySelector('.project__confirm') as HTMLElement).getAttribute(
        'role',
      ),
    ).toBe('status');

    button(fixture, 'Confirm archive').click();
    fixture.detectChanges();

    expect(archive).toHaveBeenCalledWith('ws-1', 'project-1');
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('restores an archived project after confirmation', () => {
    list.mockReturnValue(of({ projects: [ARCHIVED], nextCursor: null }));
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
    list.mockReturnValue(of({ projects: [], nextCursor: null }));
    const fixture = createSection('OWNER');

    expect(text(fixture)).toContain('No active projects yet.');
    expect(
      (fixture.nativeElement.querySelector('.state') as HTMLElement).getAttribute('role'),
    ).toBe('status');

    const select = fixture.nativeElement.querySelector(
      'select#project-filter',
    ) as HTMLSelectElement;
    select.value = 'archived';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(text(fixture)).toContain('No archived projects.');
  });

  it('searches after a debounce and resets the list', () => {
    vi.useFakeTimers();

    try {
      const fixture = createSection('OWNER');
      const input = fixture.nativeElement.querySelector(
        '.projects__search input',
      ) as HTMLInputElement;

      input.value = 'web';
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      expect(list).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(300);
      fixture.detectChanges();

      expect(list).toHaveBeenCalledTimes(2);
      expect(list).toHaveBeenLastCalledWith('ws-1', {
        status: 'active',
        q: 'web',
        limit: 20,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('appends the next page and hides Load more at the end', () => {
    list
      .mockReturnValueOnce(of({ projects: [PROJECT], nextCursor: 'project-1' }))
      .mockReturnValueOnce(of({ projects: [ARCHIVED], nextCursor: null }));

    const fixture = createSection('OWNER');

    expect(hasButton(fixture, 'Load more projects')).toBe(true);

    button(fixture, 'Load more projects').click();
    fixture.detectChanges();

    expect(list).toHaveBeenLastCalledWith('ws-1', {
      status: 'active',
      cursor: 'project-1',
      limit: 20,
    });
    expect(text(fixture)).toContain('Website redesign');
    expect(text(fixture)).toContain('Old initiative');
    expect(hasButton(fixture, 'Load more projects')).toBe(false);
  });

  it('refetches the whole loaded window after archiving', () => {
    const firstPage = Array.from({ length: 20 }, (_, index) => ({
      ...PROJECT,
      id: `project-${index}`,
      name: `Project ${index}`,
    }));
    const extra = { ...PROJECT, id: 'project-20', name: 'Project 20' };

    list
      .mockReturnValueOnce(of({ projects: firstPage, nextCursor: 'project-19' }))
      .mockReturnValueOnce(of({ projects: [extra], nextCursor: null }))
      .mockReturnValueOnce(of({ projects: [...firstPage, extra], nextCursor: null }));

    const fixture = createSection('OWNER');

    button(fixture, 'Load more projects').click();
    fixture.detectChanges();

    expect(text(fixture)).toContain('Project 20');

    button(fixture, 'Archive').click();
    fixture.detectChanges();
    button(fixture, 'Confirm archive').click();
    fixture.detectChanges();

    expect(list).toHaveBeenLastCalledWith('ws-1', { status: 'active', limit: 21 });
  });
});
