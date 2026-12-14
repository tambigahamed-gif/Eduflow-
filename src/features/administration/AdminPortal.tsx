import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight, LoaderCircle, RefreshCw, Search, X } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { supabase } from '../../lib/supabase';
import type { AdminSummary, AdminUser, ContentReviewStatus, Database, TeacherApplicationStatus } from '../../types/database';
import type { Json } from '../../types/database';

type Application = Database['public']['Tables']['role_applications']['Row'];
type Teacher = Database['public']['Tables']['teacher_profiles']['Row'];
type Submission = Database['public']['Tables']['content_submissions']['Row'];
type Notification = Database['public']['Tables']['notifications']['Row'];
type AuditLog = Database['public']['Tables']['admin_audit_logs']['Row'];
type TeacherApplicationDocument = Database['public']['Tables']['teacher_application_documents']['Row'];
type TeacherApplicationReview = Database['public']['Tables']['teacher_application_reviews']['Row'];

const PAGE_SIZE = 25;
const dateText = (value?: string | null) => value ? new Date(value).toLocaleString() : '—';
const displayName = (u: AdminUser) => `${u.first_name} ${u.last_name}`.trim() || u.email || u.user_id;

function useAdminAccess() {
  const { user, role, loading, accountLoading } = useAuth();
  return { allowed: !!user && role === 'admin', loading: loading || accountLoading, configured: !!supabase };
}

function Notice({ error, retry }: { error: string; retry?: () => void }) {
  return <div className="phase2-alert" role="alert"><AlertCircle size={18} aria-hidden="true"/><span>{error}</span>{retry && <button type="button" onClick={retry} aria-label="Réessayer"><RefreshCw size={16}/></button>}</div>;
}
function Busy() { return <div className="phase2-state" role="status"><LoaderCircle className="phase2-spin" size={22}/> Chargement…</div>; }
function Empty({ children = 'Aucun résultat.' }: { children?: ReactNode }) { return <div className="phase2-state">{children}</div>; }
function AdminFrame({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  const access = useAdminAccess();
  if (access.loading) return <main className="phase2-admin"><Busy/></main>;
  if (!access.configured) return <main className="phase2-admin"><Notice error="Le client Supabase n’est pas configuré. Aucun privilège d’administration n’est disponible."/></main>;
  if (!access.allowed) return <main className="phase2-admin"><Notice error="Accès administrateur indisponible : une session authentifiée avec le rôle admin est requise. Cette interface ne permet pas de devenir administrateur."/></main>;
  return <main className="phase2-admin"><header className="phase2-page-head"><div><p className="phase2-eyebrow">Administration</p><h1>{title}</h1><p>{description}</p></div></header>{children}</main>;
}
function useLoad<T>(loader: () => Promise<T>, queryKey: string) {
  const [data, setData] = useState<T | null>(null); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const loaderRef = useRef(loader);
  const requestId = useRef(0);
  useEffect(() => { loaderRef.current = loader; }, [loader]);
  const run = useCallback(async () => {
    const currentRequest = ++requestId.current;
    setLoading(true); setError('');
    try { const result = await loaderRef.current(); if (currentRequest === requestId.current) setData(result); }
    catch (cause) { if (currentRequest === requestId.current) setError(cause instanceof Error ? cause.message : 'Impossible de charger les données.'); }
    finally { if (currentRequest === requestId.current) setLoading(false); }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => { void run(); }, 0);
    return () => { window.clearTimeout(timer); requestId.current += 1; };
  }, [queryKey, run]);
  return { data, loading, error, reload: run };
}
function rpcError(error: { message: string } | null) { if (error) throw new Error(error.message); }
function TableWrap({ children }: { children: ReactNode }) { return <div className="phase2-table-wrap"><table className="phase2-table">{children}</table></div>; }

type StorageMetrics = { source: string; observedAt: string; returnedRows: number; totalRows: number; truncatedAtLimit: boolean; counts: { all: number; uploading: number; uploaded: number; approved: number; archived: number }; metadataBytes: number; linkedRows: number; physicalBucketMeasured: false };
type CleanupPreview = { dryRun: boolean; candidates: number; limit: number; effects: string };
type OrphanPreview = { dryRun: boolean; candidates: number; candidateBytes: number; scanned: number; listingTruncated: boolean; referencesTruncated: boolean; ageThresholdDays: number; deletionLimit: number };
function formatBytes(value: number) { if (!Number.isFinite(value) || value < 0) return '—'; if (value < 1024) return `${value} octets`; const units = ['Kio', 'Mio', 'Gio', 'Tio']; let amount = value; let index = -1; do { amount /= 1024; index += 1; } while (amount >= 1024 && index < units.length - 1); return `${amount.toFixed(1)} ${units[index]}`; }
function StorageOperations() {
  const access = useAdminAccess();
  const [metrics, setMetrics] = useState<StorageMetrics | null>(null); const [loading, setLoading] = useState(false); const [error, setError] = useState(''); const [preview, setPreview] = useState<CleanupPreview | null>(null); const [orphanPreview, setOrphanPreview] = useState<OrphanPreview | null>(null); const [confirmation, setConfirmation] = useState(''); const [orphanConfirmation, setOrphanConfirmation] = useState(''); const [result, setResult] = useState('');
  const request = useCallback(async (action: 'storageMetrics' | 'cleanupExpired' | 'cleanupOrphanObjects', confirmationValue?: string) => {
    if (!supabase) throw new Error('Supabase n’est pas configuré.');
    const { data, error: sessionError } = await supabase.auth.getSession(); rpcError(sessionError);
    const token = data.session?.access_token; if (!token) throw new Error('Session administrateur requise.');
    const response = await fetch('/api/learning-media', { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ action, ...(confirmationValue ? { confirmation: confirmationValue } : {}) }) });
    const payload = await response.json() as StorageMetrics & CleanupPreview & OrphanPreview & { error?: string; cleaned?: number; failed?: number; deleted?: number; deletedBytes?: number };
    if (!response.ok) throw new Error(payload.error || `Erreur du service (${response.status}).`);
    return payload;
  }, []);
  const reload = useCallback(async () => {
    if (!access.allowed) return;
    setLoading(true); setError('');
    try { const [m, c] = await Promise.all([request('storageMetrics'), request('cleanupExpired')]); setMetrics(m); setPreview(c); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Indicateurs de stockage indisponibles.'); }
    finally { setLoading(false); }
  }, [access.allowed, request]);
  useEffect(() => { const timer = window.setTimeout(() => { void reload(); }, 0); return () => window.clearTimeout(timer); }, [reload]);
  async function cleanExpired() {
    if (confirmation !== 'NETTOYER_LES_SESSIONS_EXPIREES' || !preview?.candidates) return;
    setLoading(true); setError(''); setResult('');
    try { const outcome = await request('cleanupExpired', confirmation); setResult(`${outcome.cleaned ?? 0} session(s) multipart interrompue(s); ${outcome.failed ?? 0} échec(s). Aucun objet finalisé n’a été supprimé.`); setConfirmation(''); await reload(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Le nettoyage a échoué.'); }
    finally { setLoading(false); }
  }
  async function inspectOrphans() {
    setLoading(true); setError('');
    try { setOrphanPreview(await request('cleanupOrphanObjects')); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'La simulation d’objets orphelins a échoué.'); }
    finally { setLoading(false); }
  }
  async function deleteOrphans() {
    if (orphanConfirmation !== 'SUPPRIMER_LES_OBJETS_VIDEO_ORPHELINS' || !orphanPreview?.candidates || orphanPreview.listingTruncated || orphanPreview.referencesTruncated) return;
    setLoading(true); setError(''); setResult('');
    try { const outcome = await request('cleanupOrphanObjects', orphanConfirmation); setResult(`${outcome.deleted ?? 0} objet(s) vidéo ancien(s) supprimé(s) après nouvelle vérification (${formatBytes(outcome.deletedBytes ?? 0)}).`); setOrphanConfirmation(''); await inspectOrphans(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'La suppression des objets orphelins a échoué.'); }
    finally { setLoading(false); }
  }
  return <section className="phase2-stat-card" style={{ marginTop: 20 }} aria-labelledby="admin-storage-title">
    <h2 id="admin-storage-title">Stockage vidéo · indicateurs et entretien</h2>
    {error && <Notice error={error} retry={() => void reload()}/>}
    {loading && !metrics ? <Busy/> : metrics ? <>
      <p><strong>{formatBytes(metrics.metadataBytes)}</strong> · somme des tailles déclarées pour les fichiers téléversés/approuvés, issue des métadonnées applicatives (pas une mesure du bucket R2).</p>
      <p>{metrics.totalRows} référence(s) vidéo SQL au total. Sur {metrics.returnedRows} ligne(s) analysée(s) : {metrics.counts.uploading} en cours · {metrics.counts.uploaded} téléversée(s) · {metrics.counts.approved} approuvée(s) · {metrics.counts.archived} archivée(s) · {metrics.linkedRows} liée(s) au catalogue.</p>
      <p>Relevé du {dateText(metrics.observedAt)} · plafond de lecture : 10 000 références{metrics.truncatedAtLimit ? ' (les compteurs de statut sont partiels)' : ''}. Ce n’est pas le volume physique du bucket; les objets orphelins ne sont pas inclus dans ce panneau.</p>
    </> : !loading && <p>Indicateurs indisponibles. Vérifie les secrets serveur Supabase/R2 et l’API configurée.</p>}
    <hr/><h3>Sessions multipart expirées</h3>
    <p>{preview ? `${preview.candidates} candidate(s) détectée(s), maximum ${preview.limit}. ${preview.effects}` : 'Aucun aperçu disponible.'}</p>
    <button className="phase2-button phase2-button-secondary" type="button" disabled={loading} onClick={() => void reload()}>Actualiser l’aperçu</button>
    {preview?.candidates ? <div><label>Pour confirmer, saisir <code>NETTOYER_LES_SESSIONS_EXPIREES</code><input value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="off"/></label><button className="phase2-button" type="button" disabled={loading || confirmation !== 'NETTOYER_LES_SESSIONS_EXPIREES'} onClick={() => void cleanExpired()}>Interrompre les sessions expirées</button></div> : null}
    <hr/><h3>Objets vidéo R2 anciens sans référence · simulation manuelle</h3>
    <p>Recherche uniquement sous <code>videos/</code>, objets de plus de 7 jours, comparaison aux références SQL; maximum 5 000 objets listés et 100 suppressions par confirmation. Les objets hors de cette portée ne sont jamais inclus.</p>
    <button className="phase2-button phase2-button-secondary" type="button" disabled={loading} onClick={() => void inspectOrphans()}>Simuler l’inventaire R2</button>
    {orphanPreview && <p role="status">Simulation : {orphanPreview.candidates} candidat(s) ({formatBytes(orphanPreview.candidateBytes)}) parmi {orphanPreview.scanned} objet(s) inspecté(s). {orphanPreview.listingTruncated || orphanPreview.referencesTruncated ? 'Inventaire tronqué : suppression désactivée.' : 'Aucun objet n’a encore été supprimé.'}</p>}
    {orphanPreview?.candidates && !orphanPreview.listingTruncated && !orphanPreview.referencesTruncated && <div><label>Pour supprimer, saisir <code>SUPPRIMER_LES_OBJETS_VIDEO_ORPHELINS</code><input value={orphanConfirmation} onChange={(event) => setOrphanConfirmation(event.target.value)} autoComplete="off"/></label><button className="phase2-button" type="button" disabled={loading || orphanConfirmation !== 'SUPPRIMER_LES_OBJETS_VIDEO_ORPHELINS'} onClick={() => void deleteOrphans()}>Supprimer jusqu’à 100 objets orphelins</button></div>}
    {result && <p role="status">{result}</p>}
  </section>;
}

export function AdminDashboard() {
  const state = useLoad(async () => { const { data, error } = await supabase!.rpc('phase2_admin_summary', {}); rpcError(error); return data as AdminSummary; }, 'admin-summary');
  return <AdminFrame title="Vue d’ensemble" description="Indicateurs réels de la plateforme.">{state.loading ? <Busy/> : state.error ? <Notice error={state.error} retry={state.reload}/> : !state.data ? <Empty/> : <section className="phase2-stat-grid" aria-label="Indicateurs">
    {[['Élèves', state.data.students], ['Parents', state.data.parents], ['Enseignants', state.data.teachers], ['Candidatures en attente', state.data.pending_role_applications], ['Contributions en attente', state.data.pending_contributions], ['Notifications non lues', state.data.unread_notifications]].map(([label, value]) => <article className="phase2-stat-card" key={String(label)}><span>{label}</span><strong>{value}</strong></article>)}
  </section>}<StorageOperations/></AdminFrame>;
}
function UserList({ roleFilter }: { roleFilter?: 'student' | 'parent' }) {
  const [query, setQuery] = useState(''); const [committed, setCommitted] = useState(''); const [offset, setOffset] = useState(0); const [busyId, setBusyId] = useState(''); const [actionError, setActionError] = useState('');
  const state = useLoad(async () => { const { data, error } = await supabase!.rpc('phase2_admin_list_users', { p_query: committed || null, p_limit: PAGE_SIZE, p_offset: offset, p_role: roleFilter ?? null }); rpcError(error); return (data ?? []) as AdminUser[]; }, `users:${roleFilter ?? 'all'}:${offset}:${committed}`);
  const users = state.data ?? [];
  async function changeRole(u: AdminUser, role: 'parent' | 'teacher', grant: boolean) { setBusyId(u.user_id); setActionError(''); try { const { error } = await supabase!.rpc('phase2_admin_set_role', { p_user_id: u.user_id, p_role: role, p_grant: grant, p_note: null }); rpcError(error); await state.reload(); } catch (e) { setActionError(e instanceof Error ? e.message : 'Modification refusée.'); } finally { setBusyId(''); } }
  return <AdminFrame title={roleFilter === 'student' ? 'Élèves' : roleFilter === 'parent' ? 'Parents' : 'Utilisateurs'} description="Recherche et gestion des rôles autorisés. Les adresses sont fournies par le RPC serveur, sans lecture de auth.users.">
    <form className="phase2-toolbar" onSubmit={e => { e.preventDefault(); setOffset(0); setCommitted(query.trim()); }}><label className="phase2-search"><Search size={17}/><span className="phase2-sr-only">Rechercher nom ou e-mail</span><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Nom ou e-mail"/></label><button className="phase2-button" type="submit">Rechercher</button></form>
    {actionError && <Notice error={actionError}/>} {state.loading ? <Busy/> : state.error ? <Notice error={state.error} retry={state.reload}/> : users.length === 0 ? <Empty/> : <TableWrap><thead><tr><th>Utilisateur</th><th>Rôles</th><th>Créé le</th><th>Actions parent/enseignant</th></tr></thead><tbody>{users.map(u => <tr key={u.user_id}><td><strong>{displayName(u)}</strong><small>{u.email ?? 'E-mail indisponible'}</small></td><td>{u.roles.join(', ') || '—'}</td><td>{dateText(u.created_at)}</td><td className="phase2-actions">{(['parent', 'teacher'] as const).map(r => <button key={r} className="phase2-button phase2-button-secondary" disabled={!!busyId || (r === 'parent' && !u.roles.includes(r) && !roleFilter)} onClick={() => void changeRole(u, r, !u.roles.includes(r))}>{busyId === u.user_id ? '…' : `${u.roles.includes(r) ? 'Révoquer' : 'Accorder'} ${r}`}</button>)}</td></tr>)}</tbody></TableWrap>}
    <nav className="phase2-pagination" aria-label="Pagination"><button className="phase2-button phase2-button-secondary" disabled={offset === 0 || state.loading} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}><ChevronLeft size={16}/> Précédent</button><span>Page {Math.floor(offset / PAGE_SIZE) + 1}</span><button className="phase2-button phase2-button-secondary" disabled={state.loading || (state.data?.length ?? 0) < PAGE_SIZE} onClick={() => setOffset(offset + PAGE_SIZE)}>Suivant <ChevronRight size={16}/></button></nav>
  </AdminFrame>;
}
export function AdminUsersPage() { return <UserList/>; }
export function AdminStudentsPage() { return <UserList roleFilter="student"/>; }
function ParentRoleApplications() {
  const [offset, setOffset] = useState(0);
  const state = useLoad(async () => { const { data, error, count } = await supabase!.from('role_applications').select('*', { count: 'exact' }).eq('requested_role', 'parent').eq('status', 'pending').order('created_at', { ascending: false }).range(offset, offset + PAGE_SIZE - 1); rpcError(error); return { applications: (data ?? []) as Application[], total: count ?? 0 }; }, `parent-role-applications:${offset}`);
  const [notes, setNotes] = useState<Record<string, string>>({}); const [error, setError] = useState(''); const [busy, setBusy] = useState('');
  async function review(id: string, approve: boolean) { setBusy(id); setError(''); try { const { error: result } = await supabase!.rpc('phase2_review_role_application', { p_application_id: id, p_approve: approve, p_note: notes[id] || null }); rpcError(result); await state.reload(); } catch (cause) { setError(cause instanceof Error ? cause.message : 'La décision a échoué.'); } finally { setBusy(''); } }
  return <AdminFrame title="Demandes d’accès parent" description="L’accès parent exige une décision administrative. Une approbation n’associe aucun enfant.">{error && <Notice error={error}/ >}{state.loading ? <Busy/> : state.error ? <Notice error={state.error} retry={state.reload}/> : !state.data?.applications.length ? <Empty>Aucune demande parent en attente.</Empty> : <><TableWrap><thead><tr><th>Demandeur</th><th>Présentation</th><th>Reçue le</th><th>Décision</th></tr></thead><tbody>{state.data.applications.map((application) => <tr key={application.id}><td>{application.user_id}</td><td>{application.presentation || '—'}</td><td>{dateText(application.created_at)}</td><td><input aria-label={`Note pour ${application.user_id}`} value={notes[application.id] ?? ''} onChange={(event) => setNotes({ ...notes, [application.id]: event.target.value })}/><button className="phase2-button" disabled={!!busy} onClick={() => void review(application.id, true)}>{busy === application.id ? '…' : 'Approuver'}</button><button className="phase2-button phase2-button-secondary" disabled={!!busy} onClick={() => void review(application.id, false)}>Refuser</button></td></tr>)}</tbody></TableWrap>{state.data.total > PAGE_SIZE && <nav className="phase2-pagination" aria-label="Pagination des demandes parent"><button className="phase2-button phase2-button-secondary" disabled={offset === 0 || state.loading} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}><ChevronLeft size={16}/> Précédent</button><span>Page {Math.floor(offset / PAGE_SIZE) + 1}</span><button className="phase2-button phase2-button-secondary" disabled={state.loading || offset + PAGE_SIZE >= state.data.total} onClick={() => setOffset(offset + PAGE_SIZE)}>Suivant <ChevronRight size={16}/></button></nav>}</>}</AdminFrame>;
}
export function AdminParentsPage() { return <><ParentRoleApplications/><UserList roleFilter="parent"/></>; }

export function AdminTeachersPage() {
  const [applicationOffset, setApplicationOffset] = useState(0); const [teacherOffset, setTeacherOffset] = useState(0);
  const state = useLoad(async () => {
    const [a, t] = await Promise.all([
      supabase!.from('role_applications').select('*', { count: 'exact' }).eq('requested_role', 'teacher').order('created_at', { ascending: false }).range(applicationOffset, applicationOffset + PAGE_SIZE - 1),
      supabase!.from('teacher_profiles').select('*', { count: 'exact' }).order('created_at', { ascending: false }).range(teacherOffset, teacherOffset + PAGE_SIZE - 1),
    ]);
    rpcError(a.error); rpcError(t.error);
    const applicationIds = (a.data ?? []).map((application) => application.id);
    const [d, r] = applicationIds.length ? await Promise.all([
      supabase!.from('teacher_application_documents').select('*').in('application_id', applicationIds).order('created_at', { ascending: false }),
      supabase!.from('teacher_application_reviews').select('*').in('application_id', applicationIds).order('created_at', { ascending: false }),
    ]) : [{ data: [], error: null }, { data: [], error: null }];
    rpcError(d.error); rpcError(r.error);
    return { applications: (a.data ?? []) as Application[], applicationTotal: a.count ?? 0, teachers: (t.data ?? []) as Teacher[], teacherTotal: t.count ?? 0, documents: (d.data ?? []) as TeacherApplicationDocument[], reviews: (r.data ?? []) as TeacherApplicationReview[] };
  }, `teacher-applications-and-profiles:${applicationOffset}:${teacherOffset}`);
  const [note, setNote] = useState<Record<string, string>>({}); const [error, setError] = useState(''); const [busy, setBusy] = useState('');
  const statusText: Record<TeacherApplicationStatus, string> = { pending: 'En attente', in_review: 'En cours d’examen', changes_requested: 'Compléments demandés', approved: 'Acceptée', rejected: 'Refusée' };
  async function review(id: string, status: TeacherApplicationStatus) {
    setBusy(id); setError('');
    try { const { error: e } = await supabase!.rpc('phase5_review_teacher_application', { p_application_id: id, p_status: status, p_note: note[id] ?? '' }); rpcError(e); await state.reload(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'La décision a échoué.'); }
    finally { setBusy(''); }
  }
  async function openDocument(document: TeacherApplicationDocument) {
    setBusy(document.id); setError('');
    try { const { data, error: signedError } = await supabase!.storage.from('eduschole-teacher-applications').createSignedUrl(document.object_path, 60, { download: document.file_name }); rpcError(signedError); if (!data?.signedUrl) throw new Error('Lien privé indisponible.'); window.open(data.signedUrl, '_blank', 'noopener,noreferrer'); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Le document ne peut pas être ouvert.'); }
    finally { setBusy(''); }
  }
  return <AdminFrame title="Enseignants" description="Examen des candidatures et justificatifs privés. Seule cette revue serveur peut activer un profil enseignant.">{error && <Notice error={error}/ >}{state.loading ? <Busy/> : state.error ? <Notice error={state.error} retry={state.reload}/> : !state.data || (!state.data.applications.length && !state.data.teachers.length) ? <Empty/> : <>
    <h2>Candidatures enseignantes</h2>{state.data.applications.length ? <div className="phase2-card-list">{state.data.applications.map((a) => {
      const docs = state.data?.documents.filter((doc) => doc.application_id === a.id) ?? [];
      const history = state.data?.reviews.filter((review) => review.application_id === a.id) ?? [];
      const currentStatus = a.review_status ?? a.status;
      return <article className="phase2-card" key={a.id}><h3>{a.contact_email || a.user_id}</h3><p className="phase2-muted">{a.user_id} · {statusText[currentStatus]} · reçue le {dateText(a.created_at)}</p>
        <dl className="phase2-list"><div><dt>Téléphone</dt><dd>{a.phone || '—'}</dd></div><div><dt>Ville / pays</dt><dd>{[a.city, a.country].filter(Boolean).join(', ') || '—'}</dd></div><div><dt>Diplômes</dt><dd>{a.degrees || '—'}</dd></div><div><dt>Spécialité</dt><dd>{a.specialty || '—'}</dd></div><div><dt>Expérience</dt><dd>{a.experience || '—'}</dd></div><div><dt>Matières / niveaux</dt><dd>{[...a.subjects, ...a.levels].join(' · ') || '—'}</dd></div><div><dt>Présentation</dt><dd>{a.presentation || '—'}</dd></div><div><dt>Motivation</dt><dd>{a.motivation || '—'}</dd></div></dl>
        <h4>Justificatifs privés</h4>{docs.length ? <ul className="phase2-list">{docs.map((doc) => <li key={doc.id}><span>{doc.file_name} · {(doc.file_size / 1024 / 1024).toFixed(1)} MiB</span><button className="phase2-button phase2-button-secondary" type="button" disabled={!!busy} onClick={() => void openDocument(doc)}>{busy === doc.id ? '…' : 'Télécharger'}</button></li>)}</ul> : <p>Aucun justificatif.</p>}
        <h4>Historique des décisions</h4>{history.length ? <ul className="phase2-list">{history.map((review) => <li key={review.id}><strong>{statusText[review.status]}</strong><span>{dateText(review.created_at)} · {review.note || 'Sans commentaire'}</span></li>)}</ul> : <p>Aucune décision enregistrée.</p>}
        {currentStatus !== 'approved' && <><label className="phase2-field">Motif ou commentaire de revue<textarea value={note[a.id] ?? ''} onChange={(event) => setNote((current) => ({ ...current, [a.id]: event.target.value }))} maxLength={2000} rows={3}/></label><div className="phase2-actions"><button className="phase2-button phase2-button-secondary" disabled={!!busy} onClick={() => void review(a.id, 'in_review')}>Marquer en examen</button><button className="phase2-button phase2-button-secondary" disabled={!!busy || !(note[a.id] ?? '').trim()} onClick={() => void review(a.id, 'changes_requested')}>Demander des compléments</button><button className="phase2-button" disabled={!!busy} onClick={() => void review(a.id, 'approved')}>Accepter et activer</button><button className="phase2-button phase2-button-danger" disabled={!!busy || !(note[a.id] ?? '').trim()} onClick={() => void review(a.id, 'rejected')}>Refuser avec motif</button></div></>}
      </article>;
    })}</div> : <Empty>Aucune candidature.</Empty>}
    <nav className="phase2-pagination" aria-label="Pagination des candidatures enseignantes"><button className="phase2-button phase2-button-secondary" disabled={applicationOffset === 0 || state.loading} onClick={() => setApplicationOffset(Math.max(0, applicationOffset - PAGE_SIZE))}><ChevronLeft size={16}/> Précédent</button><span>Page {Math.floor(applicationOffset / PAGE_SIZE) + 1} · {state.data.applicationTotal} candidature(s)</span><button className="phase2-button phase2-button-secondary" disabled={state.loading || applicationOffset + PAGE_SIZE >= state.data.applicationTotal} onClick={() => setApplicationOffset(applicationOffset + PAGE_SIZE)}>Suivant <ChevronRight size={16}/></button></nav>
    <h2>Profils enseignants</h2>{state.data.teachers.length ? <TableWrap><thead><tr><th>Utilisateur</th><th>Présentation</th><th>Disciplines</th><th>Niveaux</th><th>État</th></tr></thead><tbody>{state.data.teachers.map(t => <tr key={t.user_id}><td>{t.user_id}</td><td>{t.presentation}</td><td>{t.subjects.join(', ')}</td><td>{t.levels.join(', ')}</td><td>{t.is_active ? 'Actif' : 'Inactif'}</td></tr>)}</tbody></TableWrap> : <Empty>Aucun profil enseignant.</Empty>}
    {state.data.teacherTotal > PAGE_SIZE && <nav className="phase2-pagination" aria-label="Pagination des profils enseignants"><button className="phase2-button phase2-button-secondary" disabled={teacherOffset === 0 || state.loading} onClick={() => setTeacherOffset(Math.max(0, teacherOffset - PAGE_SIZE))}><ChevronLeft size={16}/> Précédent</button><span>Page {Math.floor(teacherOffset / PAGE_SIZE) + 1} · {state.data.teacherTotal} profil(s)</span><button className="phase2-button phase2-button-secondary" disabled={state.loading || teacherOffset + PAGE_SIZE >= state.data.teacherTotal} onClick={() => setTeacherOffset(teacherOffset + PAGE_SIZE)}>Suivant <ChevronRight size={16}/></button></nav>}
  </>}</AdminFrame>;
}

function jsonText(value: Json) { try { return JSON.stringify(value, null, 2); } catch { return String(value); } }
type SubmissionAsset = { path: string; name: string; mime: string; size: number };
function isSubmissionAsset(value: Json): value is SubmissionAsset {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  return typeof value['path'] === 'string' && typeof value['name'] === 'string'
    && typeof value['mime'] === 'string' && typeof value['size'] === 'number';
}
function submissionAssets(value: Json): SubmissionAsset[] {
  return Array.isArray(value) ? value.filter(isSubmissionAsset) : [];
}
function reviewStatusLabel(status: Submission['status']) {
  return ({ draft: 'Brouillon', submitted: 'Soumis', in_review: 'En examen', approved: 'Approuvé', rejected: 'Refusé' } as const)[status];
}
export function AdminContributionsPage() {
  const state = useLoad(async () => { const { data, error } = await supabase!.from('content_submissions').select('*').order('updated_at', { ascending: false }).limit(100); rpcError(error); return (data ?? []) as Submission[]; }, 'content-submissions');
  const [selected, setSelected] = useState<Submission | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [fileBusy, setFileBusy] = useState('');
  const [signedFiles, setSignedFiles] = useState<Record<string, string>>({});
  const [fileError, setFileError] = useState('');

  async function review(submission: Submission, status: ContentReviewStatus) {
    setBusy(submission.id); setError('');
    try {
      const metadata = submission.metadata;
      const hasPhase3Payload = typeof metadata === 'object' && metadata !== null && !Array.isArray(metadata) && 'phase3' in metadata;
      const isPhase3 = submission.content_type === 'lesson' || submission.content_type === 'video' || (submission.content_type === 'resource' && hasPhase3Payload);
      const { error: result } = isPhase3
        ? await supabase!.rpc('phase3_review_submission', { p_submission_id: submission.id, p_next_status: status, p_note: notes[submission.id] || null })
        : await supabase!.rpc('phase2_review_content', { p_submission_id: submission.id, p_next_status: status, p_note: notes[submission.id] || null });
      rpcError(result); setSelected(null); await state.reload();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'La revue a échoué.'); }
    finally { setBusy(''); }
  }
  async function createSignedFile(asset: SubmissionAsset) {
    if (!supabase) return;
    setFileBusy(asset.path); setFileError('');
    try {
      if (asset.mime === 'video/mp4' && asset.path.startsWith('r2:')) {
        const { data: auth, error: authError } = await supabase.auth.getSession();
        if (authError || !auth.session?.access_token) throw new Error('Session administrateur indisponible.');
        const response = await fetch('/api/learning-media', { method: 'POST', headers: { authorization: `Bearer ${auth.session.access_token}`, 'content-type': 'application/json' }, body: JSON.stringify({ action: 'review', submissionId: selected?.id }) });
        const result = await response.json() as { url?: string; error?: string };
        if (!response.ok || !result.url) throw new Error(result.error || 'Prévisualisation R2 indisponible.');
        setSignedFiles((current) => ({ ...current, [asset.path]: result.url! }));
      } else {
        const { data, error: storageError } = await supabase.storage.from('eduflow-teacher-contributions').createSignedUrl(asset.path, 60);
        if (storageError) throw storageError;
        setSignedFiles((current) => ({ ...current, [asset.path]: data.signedUrl }));
      }
    } catch { setFileError('Le fichier privé ne peut pas être ouvert; vérifie les droits Storage et la configuration du bucket.'); }
    finally { setFileBusy(''); }
  }
  const selectedAssets = selected ? submissionAssets(selected.assets) : [];

  return <AdminFrame title="Contributions" description="Examiner les soumissions. Une revue ne publie aucun contenu par simple affichage.">
    {error && <Notice error={error}/ >}
    {state.loading ? <Busy/> : state.error ? <Notice error={state.error} retry={state.reload}/> : !state.data?.length ? <Empty>Aucune contribution.</Empty> : <TableWrap><thead><tr><th>Titre / type</th><th>Enseignant</th><th>État</th><th>Soumise le</th><th>Actions</th></tr></thead><tbody>{state.data.map((submission) => <tr key={submission.id}>
      <td><strong>{submission.title}</strong><small>{submission.content_type} · {(submission.subjects ?? []).join(', ')}</small></td>
      <td>{submission.teacher_user_id}</td><td>{reviewStatusLabel(submission.status)}</td><td>{dateText(submission.submitted_at)}</td>
      <td className="phase2-actions"><button className="phase2-button phase2-button-secondary" onClick={() => { setSelected(submission); setFileError(''); }}>Détails / fichiers</button>
        {submission.status === 'submitted' && <button className="phase2-button" disabled={!!busy} onClick={() => void review(submission, 'in_review')}>Démarrer examen</button>}
        {submission.status === 'in_review' && <><button className="phase2-button" disabled={!!busy} onClick={() => void review(submission, 'approved')}>Approuver</button><button className="phase2-button phase2-button-secondary" disabled={!!busy} onClick={() => void review(submission, 'rejected')}>Refuser</button><input aria-label="Note de revue" value={notes[submission.id] ?? ''} onChange={(event) => setNotes({ ...notes, [submission.id]: event.target.value })}/></>}
      </td>
    </tr>)}</tbody></TableWrap>}
    {selected && <div className="phase2-modal-backdrop" role="presentation" onClick={() => setSelected(null)}><section className="phase2-modal" role="dialog" aria-modal="true" aria-labelledby="phase2-detail-title" onClick={(event) => event.stopPropagation()}>
      <button className="phase2-icon-button" aria-label="Fermer" onClick={() => setSelected(null)}><X size={18}/></button>
      <p className="phase2-eyebrow">{reviewStatusLabel(selected.status)}</p><h2 id="phase2-detail-title">{selected.title}</h2><p>{selected.description || 'Aucune description.'}</p>
      <h3>Fichiers privés</h3>
      {!selectedAssets.length ? <p>Aucun fichier associé à cette soumission.</p> : <ul className="phase2-private-files">{selectedAssets.map((asset) => <li key={asset.path}><span><strong>{asset.name}</strong><small>{asset.mime} · {(asset.size / 1024 / 1024).toFixed(1)} MiB</small></span>{signedFiles[asset.path] && asset.mime === 'video/mp4' ? <video controls playsInline preload="metadata" src={signedFiles[asset.path]} aria-label={`Prévisualisation ${asset.name}`} onError={() => setFileError('Le lien R2 de prévisualisation a expiré ou le navigateur ne peut pas lire ce fichier. Renouvelez-le.')}/> : signedFiles[asset.path] ? <a href={signedFiles[asset.path]} target="_blank" rel="noreferrer">Ouvrir le fichier (lien temporaire)</a> : <button className="phase2-button phase2-button-secondary" type="button" disabled={fileBusy === asset.path} onClick={() => void createSignedFile(asset)}>{fileBusy === asset.path ? 'Création…' : asset.mime === 'video/mp4' ? 'Prévisualiser · lien privé 15 min' : 'Créer un lien privé · 60 s'}</button>}</li>)}</ul>}
      {fileError && <Notice error={fileError}/>}
      <h3>Métadonnées</h3><pre className="phase2-json">{jsonText(selected.metadata)}</pre>
      <p>Les fichiers légers utilisent les liens Supabase Storage existants; les vidéos R2 ne sont prévisualisables que par un administrateur autorisé avant revue. Les URL sont temporaires et aucun objet n’est rendu public par l’approbation.</p>
    </section></div>}
  </AdminFrame>;
}
export function AdminNotificationsPage() {
  const [userId, setUserId] = useState(''); const [title, setTitle] = useState(''); const [body, setBody] = useState(''); const [message, setMessage] = useState(''); const [sending, setSending] = useState(false);
  const state = useLoad(async () => { const { data, error } = await supabase!.from('notifications').select('*').order('created_at', { ascending: false }).limit(100); rpcError(error); return (data ?? []) as Notification[]; }, 'admin-notifications');
  async function send(e: React.FormEvent) { e.preventDefault(); setSending(true); setMessage(''); try { const { error } = await supabase!.rpc('phase2_admin_send_notification', { p_user_id: userId.trim(), p_title: title.trim(), p_body: body.trim() }); rpcError(error); setMessage('Notification envoyée.'); setUserId(''); setTitle(''); setBody(''); await state.reload(); } catch (e) { setMessage(e instanceof Error ? e.message : 'Envoi impossible.'); } finally { setSending(false); } }
  return <AdminFrame title="Notifications" description="Composer un message pour un destinataire explicitement identifié et consulter la boîte de gestion admin."><form className="phase2-form" onSubmit={e => void send(e)}><h2>Nouvelle notification</h2><label>ID utilisateur du destinataire<input required value={userId} onChange={e => setUserId(e.target.value)} autoComplete="off"/></label><label>Titre<input required maxLength={200} value={title} onChange={e => setTitle(e.target.value)}/></label><label>Message<textarea required rows={4} value={body} onChange={e => setBody(e.target.value)}/></label><button className="phase2-button" disabled={sending}>{sending ? 'Envoi…' : 'Envoyer'}</button>{message && <p role="status">{message}</p>}</form><h2>Notifications récentes</h2>{state.loading ? <Busy/> : state.error ? <Notice error={state.error} retry={state.reload}/> : !state.data?.length ? <Empty/> : <TableWrap><thead><tr><th>Destinataire</th><th>Notification</th><th>Type</th><th>Date</th><th>Lecture</th></tr></thead><tbody>{state.data.map(n => <tr key={n.id}><td>{n.user_id}</td><td><strong>{n.title}</strong><small>{n.body}</small></td><td>{n.notification_type}</td><td>{dateText(n.created_at)}</td><td>{n.read_at ? 'Lue' : 'Non lue'}</td></tr>)}</tbody></TableWrap>}</AdminFrame>;
}
export function AdminAuditPage() {
  const state = useLoad(async () => { const { data, error } = await supabase!.from('admin_audit_logs').select('*').order('created_at', { ascending: false }).limit(100); rpcError(error); return (data ?? []) as AuditLog[]; }, 'admin-audit');
  return <AdminFrame title="Journal d’audit" description="Événements récents en lecture seule. Les journaux sont append-only.">{state.loading ? <Busy/> : state.error ? <Notice error={state.error} retry={state.reload}/> : !state.data?.length ? <Empty>Aucun événement récent.</Empty> : <TableWrap><thead><tr><th>Date</th><th>Administrateur</th><th>Action</th><th>Entité</th><th>Cible</th><th>Métadonnées</th></tr></thead><tbody>{state.data.map(l => <tr key={l.id}><td>{dateText(l.created_at)}</td><td>{l.admin_user_id}</td><td>{l.action}</td><td>{l.entity_type}{l.entity_id ? ` · ${l.entity_id}` : ''}</td><td>{l.target_user_id ?? '—'}</td><td><code>{jsonText(l.metadata)}</code></td></tr>)}</tbody></TableWrap>}</AdminFrame>;
}
