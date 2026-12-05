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
  profileUpdate: vi.fn(),
  rpc: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
  refreshAccount: vi.fn(),
  storageFrom: vi.fn(),
  storageUpload: vi.fn(),
  storageRemove: vi.fn(),
  storageCreateSignedUrl: vi.fn(),
}));

vi.mock('../../app/AuthContext', () => ({ useAuth: mocks.useAuth }));
vi.mock('../../lib/supabase', () => ({
  supabase: { from: mocks.from, rpc: mocks.rpc, storage: { from: mocks.storageFrom }, auth: { updateUser: mocks.updateUser, signOut: mocks.signOut } },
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
  query.update.mockImplementation((values) => { mocks.profileUpdate(values); isUpdate = true; return query; });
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
  mocks.storageFrom.mockReturnValue({ upload: mocks.storageUpload, remove: mocks.storageRemove, createSignedUrl: mocks.storageCreateSignedUrl });
  mocks.storageUpload.mockResolvedValue({ error: null });
  mocks.storageRemove.mockResolvedValue({ error: null });
  mocks.storageCreateSignedUrl.mockResolvedValue({ data: { signedUrl: 'https://signed.example.test/avatar.png' }, error: null });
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
    expect(screen.queryByLabelText(/Adresse HTTPS de la photo/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le profil' }));
    await waitFor(() => expect(mocks.from).toHaveBeenCalledWith('profiles'));
    await waitFor(() => expect(mocks.refreshAccount).toHaveBeenCalled());
    expect(await screen.findByText('Profil enregistré.')).toBeTruthy();
  });

  it('téléverse une photo autorisée dans le bucket privé puis enregistre le profil', async () => {
    renderSettings('student');
    const file = new File(['photo-test'], 'portrait.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText('Choisir une photo de profil'), { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le profil' }));

    await waitFor(() => expect(mocks.storageUpload).toHaveBeenCalledOnce());
    const [path, uploadedFile, options] = mocks.storageUpload.mock.calls[0];
    expect(path).toMatch(/^user-1\/.+\.png$/);
    expect(uploadedFile).toBe(file);
    expect(options).toMatchObject({ contentType: 'image/png', upsert: false });
    expect(mocks.storageFrom).toHaveBeenCalledWith('eduflow-profile-avatars');
    expect(mocks.profileUpdate).toHaveBeenCalledWith(expect.objectContaining({ avatar_url: path }));
    expect(await screen.findByText('Profil enregistré.')).toBeTruthy();
  });

  it('refuse une photo dont le format ne fait pas partie des types autorisés', async () => {
    renderSettings('student');
    const file = new File(['<svg/>'], 'avatar.svg', { type: 'image/svg+xml' });
    fireEvent.change(screen.getByLabelText('Choisir une photo de profil'), { target: { files: [file] } });
    expect(await screen.findByText('Choisis une image JPEG, PNG ou WebP.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le profil' }));
    await waitFor(() => expect(mocks.from).toHaveBeenCalledWith('profiles'));
    expect(mocks.storageUpload).not.toHaveBeenCalled();
  });

  it('refuse une photo qui dépasse 5 Mo', async () => {
    renderSettings('student');
    const file = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'trop-lourde.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText('Choisir une photo de profil'), { target: { files: [file] } });
    expect(await screen.findByText('La photo ne doit pas dépasser 5 Mo.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le profil' }));
    await waitFor(() => expect(mocks.from).toHaveBeenCalledWith('profiles'));
    expect(mocks.storageUpload).not.toHaveBeenCalled();
  });

  it('génère une URL signée pour afficher un avatar stocké en privé', async () => {
    mockRole('student');
    mocks.useAuth.mockReturnValue({
      user: { id: 'user-1', email: 'awa@example.test', email_confirmed_at: null, last_sign_in_at: null },
      profile: { first_name: 'Awa', last_name: 'Traore', avatar_url: 'user-1/portrait.webp' },
      roles: ['student'], refreshAccount: mocks.refreshAccount,
    });
    renderSettings('student');
    await waitFor(() => expect(mocks.storageCreateSignedUrl).toHaveBeenCalledWith('user-1/portrait.webp', 60 * 60));
    const image = await screen.findByAltText('Photo de profil de Awa Traore');
    expect(image.getAttribute('src')).toBe('https://signed.example.test/avatar.png');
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
