import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    title: 'Sign in · WorkNest',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login-page/login-page').then((m) => m.LoginPage),
  },
  {
    path: '',
    pathMatch: 'full',
    title: 'Workspaces · WorkNest',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/workspaces/workspace-list-page/workspace-list-page').then(
        (m) => m.WorkspaceListPage,
      ),
  },
  {
    path: 'workspaces/:workspaceId',
    title: 'Workspace · WorkNest',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/workspaces/workspace-detail-page/workspace-detail-page').then(
        (m) => m.WorkspaceDetailPage,
      ),
  },
  {
    path: 'workspaces/:workspaceId/projects/:projectId',
    title: 'Project · WorkNest',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/projects/project-detail-page/project-detail-page').then(
        (m) => m.ProjectDetailPage,
      ),
  },
  {
    path: 'status',
    title: 'API status · WorkNest',
    loadComponent: () =>
      import('./features/system-status/system-status-page').then((m) => m.SystemStatusPage),
  },
  // Unknown URLs fall back to the entry route, which the guards then resolve.
  { path: '**', redirectTo: '' },
];
