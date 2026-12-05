import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { UserPreferencesProvider } from '../../app/UserPreferencesContext';
import { AdminLayout, ParentLayout, TeacherLayout } from '../../layouts/RoleLayout';
import { StudentLayout } from '../../layouts/StudentLayout';
import { AccountSettingsPage } from './AccountSettingsPage';
import type { AppRole } from '../../types/database';

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  from: vi.fn(),
  rpc: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
  refreshAccount: vi.fn(),
}));

vi.mock('../../app/AuthContext', () => ({ useAuth: mocks.useAuth }));
vi.mock('../../lib/supabase', () => ({
  supabase: { from: mocks.from, rpc: mocks.rpc, auth: { updateUser: mocks.updateUser, signOut: mocks.signOut } },
}));

function createQuery() {
  let isUpdate = false;
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi.fn(),
    update: vi.fn(),
  };
  query.select.mockImplementation(() => query);
  query.eq.mockImplementation(() => query);
  query.update.mockImplementation(() => { isUpdate = true; return query; });
  query.maybeSingle.mockImplementation(async () => ({ data: isUpdate ? { user_id: 'user-1' } : null, error: null }));
  return query;
}

function renderSettings(role: AppRole) {
  return render(<MemoryRouter><UserPreferencesProvider><AccountSettingsPage role={role} /></UserPreferencesProvider></MemoryRouter>);
}
function mockRole(role: AppRole) {
  mocks.useAuth.mockReturnValue({
    user: { id: 'user-1', email: 'awa@example.test', email_confirmed_at: '2026-01-01T00:00:00Z', last_sign_in_at: '2026-01-02T00:00:00Z' },
    profile: { first_name: 'Awa', last_name: 'Traore', avatar_url: null },
    roles: [role],
    refreshAccount: mocks.refreshAccount,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  mockRole('student');
  mocks.from.mockImplementation(() => createQuery());
  mocks.rpc.mockResolvedValue({ error: null });
  mocks.updateUser.mockResolvedValue({ error: null });
  mocks.signOut.mockResolvedValue({ error: null });
  mocks.refreshAccount.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.theme;
  window.localStorage.clear();
});

describe('Paramètres Eduschole', () => {
  it.each([
    ['student', 'élève'],
    ['parent', 'parent'],
    ['teacher', 'enseignant'],
    ['admin', 'administrateur'],
  ] as const)('affiche les mêmes catégories sécurisées dans l’espace %s', async (role, label) => {
    renderSettings(role);
    await screen.findByLabelText('Fréquence souhaitée pour les rapports');
    expect(screen.getByRole('heading', { name: 'Paramètres' })).toBeTruthy();
    expect(screen.getByText(new RegExp(`espace ${label}`))).toBeTruthy();
    for (const section of ['Mon profil', 'Sécurité', 'Notifications', 'Apparence', 'Langue', 'Préférences', 'Aide et assistance', 'À propos']) {
      expect(screen.getByRole('heading', { name: section })).toBeTruthy();
    }
  });

  it('mémorise le thème sombre et le menu compact dans ce navigateur', async () => {
    renderSettings('student');
    fireEvent.click(screen.getByRole('button', { name: 'Sombre' }));
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('dark'));
    expect(window.localStorage.getItem('eduschole:theme')).toBe('dark');
    fireEvent.click(screen.getByLabelText(/Menu latéral compact/));
    expect(window.localStorage.getItem('eduschole:sidebar-collapsed')).toBe('true');
  });

  it('enregistre les préférences de notification via le RPC propriétaire', async () => {
    renderSettings('parent');
    await screen.findByLabelText('Fréquence souhaitée pour les rapports');
    fireEvent.change(screen.getByLabelText('Fréquence souhaitée pour les rapports'), { target: { value: 'weekly' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer les préférences' }));
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith('phase2_update_notification_preferences', { p_report_frequency: 'weekly', p_in_app_enabled: true }));
    expect(await screen.findByText('Préférences de notification enregistrées.')).toBeTruthy();
  });

  it('met à jour uniquement le profil du compte connecté', async () => {
    renderSettings('teacher');
    fireEvent.change(screen.getByLabelText('Prénom'), { target: { value: 'Aminata' } });
    fireEvent.change(screen.getByLabelText('Adresse HTTPS de la photo'), { target: { value: 'https://images.example.test/awa.png' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le profil' }));
    await waitFor(() => expect(mocks.from).toHaveBeenCalledWith('profiles'));
    await waitFor(() => expect(mocks.refreshAccount).toHaveBeenCalled());
    expect(await screen.findByText('Profil enregistré.')).toBeTruthy();
  });

  it('utilise Supabase Auth pour le mot de passe et la fermeture des autres sessions', async () => {
    renderSettings('admin');
    fireEvent.change(screen.getByLabelText('Nouveau mot de passe'), { target: { value: 'motdepasse!2026' } });
    fireEvent.change(screen.getByLabelText('Confirmer le mot de passe'), { target: { value: 'motdepasse!2026' } });
    fireEvent.click(screen.getByRole('button', { name: 'Mettre à jour le mot de passe' }));
    await waitFor(() => expect(mocks.updateUser).toHaveBeenCalledWith({ password: 'motdepasse!2026' }));
    fireEvent.click(screen.getByRole('button', { name: 'Fermer les autres sessions' }));
    await waitFor(() => expect(mocks.signOut).toHaveBeenCalledWith({ scope: 'others' }));
  });
});


describe('Navigation élève', () => {
  function renderStudentNavigation() {
    return render(<MemoryRouter><UserPreferencesProvider><StudentLayout /></UserPreferencesProvider></MemoryRouter>);
  }

  it('réduit et développe le menu en enregistrant le choix', () => {
    const { container } = renderStudentNavigation();
    const shell = container.querySelector('.student-app-shell');
    expect(shell?.classList.contains('sidebar-collapsed')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Réduire la navigation' }));
    expect(shell?.classList.contains('sidebar-collapsed')).toBe(true);
    expect(window.localStorage.getItem('eduschole:sidebar-collapsed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Développer la navigation' }));
    expect(shell?.classList.contains('sidebar-collapsed')).toBe(false);
  });

  it('ouvre et ferme le tiroir de navigation mobile', () => {
    const { container } = renderStudentNavigation();
    const sidebar = container.querySelector('.student-sidebar');
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir la navigation' }));
    expect(sidebar?.classList.contains('sidebar-open')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Fermer la navigation' }));
    expect(sidebar?.classList.contains('sidebar-open')).toBe(false);
  });
});


describe('Entrée Paramètres des espaces rôle', () => {
  function renderRoleNavigation(role: 'parent' | 'teacher' | 'admin') {
    const layout = role === 'parent' ? <ParentLayout /> : role === 'teacher' ? <TeacherLayout /> : <AdminLayout />;
    return render(<MemoryRouter><UserPreferencesProvider>{layout}</UserPreferencesProvider></MemoryRouter>);
  }

  it.each([
    ['parent', '/parent/settings'],
    ['teacher', '/teacher/settings'],
    ['admin', '/admin/settings'],
  ] as const)('dirige le rôle %s vers ses paramètres dédiés', (role, href) => {
    mockRole(role);
    renderRoleNavigation(role);
    expect(screen.getByRole('link', { name: 'Paramètres' }).getAttribute('href')).toBe(href);
  });
});
