import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Bell, CheckCircle2, CircleHelp, ExternalLink, Globe2, Info, LockKeyhole, Moon, Palette, Settings, ShieldCheck, Sun, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../app/AuthContext';
import { useUserPreferences, type ThemePreference } from '../../app/UserPreferencesContext';
import { supabase } from '../../lib/supabase';
import type { AppRole } from '../../types/database';

type ReportFrequency = 'none' | 'weekly' | 'monthly';
const roleNames: Record<AppRole, string> = { student: 'Élève', parent: 'Parent', teacher: 'Enseignant', admin: 'Administrateur' };
const roleHomes: Record<AppRole, string> = { student: '/dashboard', parent: '/parent/dashboard', teacher: '/teacher/dashboard', admin: '/admin' };

function SettingsSection({ id, title, description, icon, children }: { id: string; title: string; description: string; icon: ReactNode; children: ReactNode }) {
  return <section className="settings-section" id={id} aria-labelledby={`${id}-title`}><header className="settings-section-heading"><span aria-hidden="true">{icon}</span><div><h2 id={`${id}-title`}>{title}</h2><p>{description}</p></div></header>{children}</section>;
}
function FormMessage({ children, kind = 'success' }: { children: ReactNode; kind?: 'success' | 'error' }) {
  return <p className={`settings-message settings-message-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>{kind === 'success' && <CheckCircle2 size={16} aria-hidden="true" />}{children}</p>;
}
function avatarUrlIsSafe(value: string) {
  if (!value) return true;
  try { return new URL(value).protocol === 'https:'; } catch { return false; }
}

export function AccountSettingsPage({ role }: { role: AppRole }) {
  const { user, profile, refreshAccount } = useAuth();
  const { theme, setTheme, sidebarCollapsed, setSidebarCollapsed } = useUserPreferences();
  const [firstName, setFirstName] = useState(profile?.first_name ?? '');
  const [lastName, setLastName] = useState(profile?.last_name ?? '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatar_url ?? '');
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileMessage, setProfileMessage] = useState('');
  const [emailDraft, setEmailDraft] = useState(user?.email ?? '');
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailMessage, setEmailMessage] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [securityMessage, setSecurityMessage] = useState('');
  const [frequency, setFrequency] = useState<ReportFrequency>('none');
  const [inAppEnabled, setInAppEnabled] = useState(true);
  const [notificationLoading, setNotificationLoading] = useState(true);
  const [notificationBusy, setNotificationBusy] = useState(false);
  const [notificationError, setNotificationError] = useState('');
  const [notificationMessage, setNotificationMessage] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      const client = supabase;
      if (!user || !client) {
        if (active) { setNotificationError('Les préférences de notification nécessitent une connexion à Eduschole.'); setNotificationLoading(false); }
        return;
      }
      setNotificationLoading(true);
      setNotificationError('');
      const { data, error } = await client.from('notification_preferences').select('report_frequency,in_app_enabled').eq('user_id', user.id).maybeSingle();
      if (!active) return;
      if (error) setNotificationError('Les préférences ne peuvent pas être chargées. Vérifie la migration Phase 2 et réessaie.');
      else if (data) { setFrequency(data.report_frequency); setInAppEnabled(data.in_app_enabled); }
      setNotificationLoading(false);
    };
    void load();
    return () => { active = false; };
  }, [user]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const client = supabase;
    if (!client || !user) { setProfileMessage('La connexion à Eduschole est indisponible.'); return; }
    const cleanAvatar = avatarUrl.trim();
    if (!avatarUrlIsSafe(cleanAvatar)) { setProfileMessage('La photo doit utiliser une adresse HTTPS valide.'); return; }
    setProfileBusy(true); setProfileMessage('');
    const { data, error } = await client.from('profiles').update({ first_name: firstName.trim(), last_name: lastName.trim(), avatar_url: cleanAvatar || null }).eq('user_id', user.id).select('user_id').maybeSingle();
    setProfileBusy(false);
    if (error || !data) { setProfileMessage('Le profil n’a pas pu être enregistré. Vérifie que ton profil est disponible, puis réessaie.'); return; }
    await refreshAccount();
    setProfileMessage('Profil enregistré.');
  }

  async function updateEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const client = supabase;
    const email = emailDraft.trim();
    if (!client || !user || !email) return;
    if (email.toLowerCase() === (user.email ?? '').toLowerCase()) { setEmailMessage('Cette adresse est déjà celle du compte.'); return; }
    setEmailBusy(true); setEmailMessage('');
    const { error } = await client.auth.updateUser({ email });
    setEmailBusy(false);
    setEmailMessage(error ? 'La demande de changement d’adresse a échoué. Réessaie plus tard.' : 'Demande envoyée. Confirme la nouvelle adresse depuis le message reçu pour terminer le changement.');
  }

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const client = supabase;
    if (!client) { setSecurityMessage('La connexion à Eduschole est indisponible.'); return; }
    if (newPassword.length < 8) { setSecurityMessage('Le nouveau mot de passe doit contenir au moins 8 caractères.'); return; }
    if (newPassword !== confirmPassword) { setSecurityMessage('Les deux mots de passe ne correspondent pas.'); return; }
    setPasswordBusy(true); setSecurityMessage('');
    const { error } = await client.auth.updateUser({ password: newPassword });
    setPasswordBusy(false);
    if (error) { setSecurityMessage('Le mot de passe n’a pas pu être modifié. Vérifie la connexion et réessaie.'); return; }
    setNewPassword(''); setConfirmPassword('');
    setSecurityMessage('Mot de passe modifié.');
  }

  async function closeOtherSessions() {
    const client = supabase;
    if (!client) { setSecurityMessage('La gestion des sessions est indisponible.'); return; }
    setSecurityMessage('');
    const { error } = await client.auth.signOut({ scope: 'others' });
    setSecurityMessage(error ? 'Les autres sessions n’ont pas pu être fermées.' : 'Les autres sessions ont été fermées. Cette session reste active.');
  }

  async function saveNotifications(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const client = supabase;
    if (!client) { setNotificationMessage('La connexion à Eduschole est indisponible.'); return; }
    setNotificationBusy(true); setNotificationMessage('');
    const { error } = await client.rpc('phase2_update_notification_preferences', { p_report_frequency: frequency, p_in_app_enabled: inAppEnabled });
    setNotificationBusy(false);
    setNotificationMessage(error ? 'Les préférences n’ont pas été enregistrées. Vérifie la migration Phase 2 et réessaie.' : 'Préférences de notification enregistrées.');
  }

  const displayName = [profile?.first_name, profile?.last_name].filter(Boolean).join(' ') || user?.email || 'Compte Eduschole';
  const initials = `${profile?.first_name?.[0] ?? ''}${profile?.last_name?.[0] ?? ''}`.trim() || user?.email?.[0]?.toUpperCase() || 'E';
  const resolvedAvatar = avatarUrlIsSafe(profile?.avatar_url ?? '') ? profile?.avatar_url : null;

  return <main className="settings-page">
    <header className="settings-page-heading"><span className="settings-page-icon"><Settings size={23} /></span><div><p className="phase2-eyebrow">COMPTE EDUSCHOLE</p><h1>Paramètres</h1><p>Gère ton profil, ta sécurité et tes préférences pour l’espace {roleNames[role].toLowerCase()}.</p></div></header>

    <SettingsSection id="settings-profile" title="Mon profil" description="Informations personnelles associées à ton compte." icon={<UserRound size={19} />}>
      <form className="settings-card" onSubmit={(event) => void saveProfile(event)}>
        <div className="settings-profile-preview">{resolvedAvatar ? <img src={resolvedAvatar} alt={`Photo de profil de ${displayName}`} /> : <span aria-label="Aucune photo de profil">{initials}</span>}<div><strong>Photo de profil</strong><small>Colle l’adresse HTTPS d’une image. Aucun fichier n’est transféré ni stocké ici.</small></div></div>
        <label className="phase2-field">Adresse HTTPS de la photo<input type="url" inputMode="url" autoComplete="url" value={avatarUrl} maxLength={1000} placeholder="https://…" onChange={(event) => setAvatarUrl(event.target.value)} /></label>
        <div className="settings-form-grid"><label className="phase2-field">Prénom<input autoComplete="given-name" value={firstName} maxLength={80} onChange={(event) => setFirstName(event.target.value)} /></label><label className="phase2-field">Nom<input autoComplete="family-name" value={lastName} maxLength={80} onChange={(event) => setLastName(event.target.value)} /></label></div>
        {profileMessage && <FormMessage kind={profileMessage.includes('enregistré') ? 'success' : 'error'}>{profileMessage}</FormMessage>}
        <button className="phase2-button" type="submit" disabled={profileBusy || !supabase}>{profileBusy ? 'Enregistrement…' : 'Enregistrer le profil'}</button>
      </form>
      <form className="settings-card" onSubmit={(event) => void updateEmail(event)}><h3>Adresse e-mail</h3><p className="settings-current-value">Adresse actuelle : <strong>{user?.email ?? 'Indisponible'}</strong></p><label className="phase2-field">Nouvelle adresse<input type="email" autoComplete="email" required value={emailDraft} onChange={(event) => setEmailDraft(event.target.value)} /></label>{emailMessage && <FormMessage kind={emailMessage.startsWith('Demande envoyée') || emailMessage.startsWith('Cette adresse') ? 'success' : 'error'}>{emailMessage}</FormMessage>}<button className="phase2-button phase2-button-secondary" type="submit" disabled={emailBusy || !supabase}>{emailBusy ? 'Envoi…' : 'Demander le changement d’adresse'}</button><p className="phase2-help">Le changement ne sera actif qu’après confirmation par e-mail.</p></form>
    </SettingsSection>

    <SettingsSection id="settings-security" title="Sécurité" description="Mets à jour tes identifiants et protège les sessions de ton compte." icon={<LockKeyhole size={19} />}>
      <form className="settings-card" onSubmit={(event) => void updatePassword(event)}><h3>Modifier le mot de passe</h3><div className="settings-form-grid"><label className="phase2-field">Nouveau mot de passe<input type="password" autoComplete="new-password" minLength={8} required value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /></label><label className="phase2-field">Confirmer le mot de passe<input type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} /></label></div><button className="phase2-button" type="submit" disabled={passwordBusy || !supabase}>{passwordBusy ? 'Mise à jour…' : 'Mettre à jour le mot de passe'}</button></form>
      <div className="settings-card"><h3><ShieldCheck size={17} /> Protection du compte</h3><div className="settings-info-row"><span>Adresse e-mail</span><strong>{user?.email_confirmed_at ? 'Confirmée' : 'Confirmation non détectée'}</strong></div><div className="settings-info-row"><span>Dernière connexion connue</span><strong>{user?.last_sign_in_at ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(user.last_sign_in_at)) : 'Information indisponible'}</strong></div><p className="phase2-help">La validation en deux étapes n’est pas configurée dans l’application.</p><button className="phase2-button phase2-button-secondary" type="button" onClick={() => void closeOtherSessions()} disabled={!supabase}>Fermer les autres sessions</button></div>
      {securityMessage && <FormMessage kind={securityMessage.includes('pas pu') || securityMessage.includes('indisponible') || securityMessage.includes('doit contenir') || securityMessage.includes('correspondent') ? 'error' : 'success'}>{securityMessage}</FormMessage>}
    </SettingsSection>

    <SettingsSection id="settings-notifications" title="Notifications" description="Préférences enregistrées pour ton compte. Les rapports peuvent être consultés dans l’application." icon={<Bell size={19} />}>
      {notificationLoading ? <div className="settings-card" role="status">Chargement des préférences…</div> : notificationError ? <div className="settings-card"><FormMessage kind="error">{notificationError}</FormMessage></div> : <form className="settings-card" onSubmit={(event) => void saveNotifications(event)}><label className="phase2-field">Fréquence souhaitée pour les rapports<select value={frequency} onChange={(event) => setFrequency(event.target.value as ReportFrequency)}><option value="none">Aucun rapport</option><option value="weekly">Hebdomadaire</option><option value="monthly">Mensuelle</option></select></label><label className="settings-toggle"><span><strong>Notifications dans l’application</strong><small>Activer les notifications d’événements Eduschole pour ce compte.</small></span><input type="checkbox" checked={inAppEnabled} onChange={(event) => setInAppEnabled(event.target.checked)} /></label><p className="phase2-help">L’envoi automatique de rapports ou de notifications par e-mail n’est pas activé. Les messages envoyés manuellement par l’administration peuvent rester visibles même si les notifications in-app sont désactivées.</p>{notificationMessage && <FormMessage kind={notificationMessage.includes('n’ont pas') || notificationMessage.includes('indisponible') ? 'error' : 'success'}>{notificationMessage}</FormMessage>}<button className="phase2-button" type="submit" disabled={notificationBusy || !supabase}>{notificationBusy ? 'Enregistrement…' : 'Enregistrer les préférences'}</button></form>}
    </SettingsSection>

    <SettingsSection id="settings-appearance" title="Apparence" description="Choisis l’apparence de l’application; ton choix est mémorisé dans ce navigateur." icon={<Palette size={19} />}>
      <div className="settings-card"><div className="settings-theme-options" role="group" aria-label="Thème de l’application">{([{ value: 'light', label: 'Clair', icon: <Sun size={18} /> }, { value: 'dark', label: 'Sombre', icon: <Moon size={18} /> }, { value: 'system', label: 'Système', icon: <Globe2 size={18} /> }] as { value: ThemePreference; label: string; icon: ReactNode }[]).map((option) => <button key={option.value} className={`settings-theme-choice${theme === option.value ? ' selected' : ''}`} type="button" aria-pressed={theme === option.value} onClick={() => setTheme(option.value)}>{option.icon}<span>{option.label}</span></button>)}</div></div>
    </SettingsSection>

    <SettingsSection id="settings-language" title="Langue" description="Le français reste la langue principale d’Eduschole." icon={<Globe2 size={19} />}>
      <div className="settings-card"><div className="settings-info-row"><span>Langue de l’interface</span><strong>Français</strong></div><p className="phase2-help">La structure est prête à accueillir d’autres traductions lorsqu’elles seront disponibles; aucune langue incomplète n’est proposée.</p></div>
    </SettingsSection>

    <SettingsSection id="settings-preferences" title="Préférences" description="Options générales adaptées à ton espace actuel." icon={<Settings size={19} />}>
      <div className="settings-card"><label className="settings-toggle"><span><strong>Menu latéral compact</strong><small>Afficher les icônes sans les libellés sur ordinateur. Le choix est conservé pour les autres espaces de ce navigateur.</small></span><input type="checkbox" checked={sidebarCollapsed} onChange={(event) => setSidebarCollapsed(event.target.checked)} /></label><div className="settings-info-row"><span>Espace actif</span><strong>{roleNames[role]}</strong></div><Link className="settings-inline-link" to={roleHomes[role]}>Ouvrir le tableau de bord {roleNames[role].toLowerCase()}</Link></div>
    </SettingsSection>

    <SettingsSection id="settings-help" title="Aide et assistance" description="Retrouve les informations et ressources déjà disponibles." icon={<CircleHelp size={19} />}>
      <div className="settings-card settings-help-links"><Link to="/faq">Questions fréquentes <ExternalLink size={15} /></Link><Link to="/contact">Contacter l’assistance <ExternalLink size={15} /></Link></div>
    </SettingsSection>

    <SettingsSection id="settings-about" title="À propos" description="Informations générales sur le service." icon={<Info size={19} />}>
      <div className="settings-card"><div className="settings-info-row"><span>Application</span><strong>Eduschole</strong></div><div className="settings-info-row"><span>Version</span><strong>0.1.0</strong></div><p className="phase2-help">Plateforme d’apprentissage et de suivi scolaire.</p></div>
    </SettingsSection>
  </main>;
}
