import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { ArrowLeft, BriefcaseBusiness, CheckCircle2, Clock3, FileText, Send, ShieldCheck, Trash2, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../app/AuthContext';
import { ConfigNotice } from '../../components/ConfigNotice';
import { supabase } from '../../lib/supabase';
import type { Database, RequestedRole, TeacherApplicationStatus } from '../../types/database';
import { teacherApplicationJourney } from './teacherApplicationJourney';

type Application = Database['public']['Tables']['role_applications']['Row'];
type ApplicationDocument = Database['public']['Tables']['teacher_application_documents']['Row'];
type Review = Database['public']['Tables']['teacher_application_reviews']['Row'];
type FormValues = { phone: string; city: string; country: string; degrees: string; specialty: string; experience: string; presentation: string; motivation: string; subjects: string; levels: string };
const emptyForm: FormValues = { phone: '', city: '', country: '', degrees: '', specialty: '', experience: '', presentation: '', motivation: '', subjects: '', levels: '' };
const statusLabels: Record<TeacherApplicationStatus, string> = { pending: 'En attente', in_review: 'En cours d’examen', changes_requested: 'Informations complémentaires demandées', approved: 'Acceptée', rejected: 'Refusée' };
const bucket = 'eduschole-teacher-applications';
const allowedMimes = new Set(['application/pdf', 'image/jpeg', 'image/png']);
const fileLimit = 15 * 1024 * 1024;
function safeFileName(name: string) { return name.normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g, '_').slice(-120) || 'document'; }
function applicationStatus(application: Application): TeacherApplicationStatus {
  if (application.requested_role !== 'teacher') return application.status;
  return application.review_status ?? application.status;
}

function TeacherJourney({ status }: { status: TeacherApplicationStatus | null }) {
  const journey = teacherApplicationJourney(status);
  const steps = ['Créer un compte de base', 'Déposer ou compléter le dossier', 'Examen administratif', 'Accès enseignant après approbation'];
  return <section className={`phase2-card role-journey role-journey-${journey.state}`} aria-label="Étapes de candidature enseignante"><h2>{journey.heading}</h2><p>{journey.description}</p><ol className="journey-steps">{steps.map((step, index) => {
    const number = index + 1;
    const done = journey.state === 'approved' || number < journey.activeStep;
    return <li key={step} className={`journey-step${done ? ' is-done' : number === journey.activeStep ? ' is-current' : ''}`} aria-current={number === journey.activeStep && journey.state !== 'approved' ? 'step' : undefined}><span className="journey-step-number">{done ? <CheckCircle2 size={15}/> : number}</span><span>{step}</span></li>;
  })}</ol></section>;
}

export function RoleApplicationPage() {
  const { user, roles, profile } = useAuth();
  const [applications, setApplications] = useState<Application[]>([]);
  const [documents, setDocuments] = useState<ApplicationDocument[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [role, setRole] = useState<RequestedRole>('teacher');
  const [form, setForm] = useState<FormValues>(emptyForm);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const teacherApplication = useMemo(() => applications.find((application) => application.requested_role === 'teacher') ?? null, [applications]);
  const canEditTeacher = !teacherApplication || ['pending', 'changes_requested', 'rejected'].includes(applicationStatus(teacherApplication));
  const refresh = useCallback(async () => {
    if (!user || !supabase) { setApplications([]); setDocuments([]); setReviews([]); setLoading(false); return; }
    setLoading(true); setError('');
    const { data, error: queryError } = await supabase.from('role_applications').select('*').eq('user_id', user.id).order('created_at', { ascending: false });
    if (queryError) { setError('Les demandes ne peuvent pas être chargées. Vérifie l’application des migrations Phase 2 et candidature.'); setApplications([]); setLoading(false); return; }
    const rows = (data ?? []) as Application[];
    setApplications(rows);
    const teacher = rows.find((application) => application.requested_role === 'teacher');
    if (teacher) {
      setForm({
        phone: teacher.phone, city: teacher.city, country: teacher.country, degrees: teacher.degrees,
        specialty: teacher.specialty, experience: teacher.experience, presentation: teacher.presentation ?? '',
        motivation: teacher.motivation, subjects: teacher.subjects.join(', '), levels: teacher.levels.join(', '),
      });
      const [docResult, reviewResult] = await Promise.all([
        supabase.from('teacher_application_documents').select('*').eq('application_id', teacher.id).order('created_at', { ascending: false }),
        supabase.from('teacher_application_reviews').select('*').eq('application_id', teacher.id).order('created_at', { ascending: false }),
      ]);
      if (docResult.error || reviewResult.error) setError('Le dossier ou son historique ne peut pas être chargé.');
      setDocuments((docResult.data ?? []) as ApplicationDocument[]);
      setReviews((reviewResult.data ?? []) as Review[]);
    } else { setDocuments([]); setReviews([]); }
    setLoading(false);
  }, [user]);
  useEffect(() => { const timer = window.setTimeout(() => { void refresh(); }, 0); return () => window.clearTimeout(timer); }, [refresh]);

  function update(field: keyof FormValues, value: string) { setForm((current) => ({ ...current, [field]: value })); }
  function chooseFiles(event: ChangeEvent<HTMLInputElement>) {
    const selected = [...(event.target.files ?? [])];
    event.target.value = '';
    const invalid = selected.find((file) => !allowedMimes.has(file.type) || file.size > fileLimit);
    if (invalid) { setMessage('Fichier refusé : seuls PDF, JPEG et PNG de 15 MiB maximum sont acceptés.'); return; }
    setFiles((current) => [...current, ...selected]); setMessage('');
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !user) return;
    if (role === 'parent') {
      setBusy(true); setMessage('');
      const { error: submitError } = await supabase.rpc('phase2_apply_for_role', { p_role: role, p_presentation: null, p_subjects: [], p_levels: [] });
      setBusy(false);
      if (submitError) setMessage('Une demande existe déjà ou ce rôle est déjà attribué à ce compte.');
      else { setMessage('Demande parent envoyée. L’approbation ne crée aucune liaison avec un enfant.'); await refresh(); }
      return;
    }
    if (!canEditTeacher) { setMessage('Votre dossier ne peut pas être modifié dans son état actuel.'); return; }
    setBusy(true); setMessage('');
    let savedApplicationId: string | null = null;
    const completedFiles: File[] = [];
    try {
      const { data: applicationId, error: saveError } = await supabase.rpc('phase5_save_teacher_application', {
        p_phone: form.phone.trim(), p_city: form.city.trim(), p_country: form.country.trim(), p_degrees: form.degrees.trim(),
        p_specialty: form.specialty.trim(), p_experience: form.experience.trim(), p_presentation: form.presentation.trim(),
        p_motivation: form.motivation.trim(), p_subjects: form.subjects.split(',').map((item) => item.trim()).filter(Boolean),
        p_levels: form.levels.split(',').map((item) => item.trim()).filter(Boolean),
      });
      if (saveError || !applicationId) throw saveError ?? new Error('Identifiant de candidature manquant.');
      savedApplicationId = applicationId;
      let uploaded = 0;
      for (const file of files) {
        const objectPath = `${user.id}/${applicationId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
        const { error: uploadError } = await supabase.storage.from(bucket).upload(objectPath, file, { contentType: file.type, upsert: false });
        if (uploadError) throw uploadError;
        const { error: metadataError } = await supabase.from('teacher_application_documents').insert({
          application_id: applicationId, user_id: user.id, object_path: objectPath,
          file_name: file.name.slice(0, 255), mime_type: file.type, file_size: file.size,
        });
        if (metadataError) {
          await supabase.storage.from(bucket).remove([objectPath]);
          throw metadataError;
        }
        completedFiles.push(file);
        uploaded += 1;
      }
      setFiles([]);
      setMessage(uploaded ? `Candidature enregistrée et ${uploaded} justificatif(s) transmis. L’accès enseignant reste réservé à l’approbation administrative.` : 'Candidature enregistrée. L’accès enseignant reste réservé à l’approbation administrative.');
      await refresh();
    } catch (cause) {
      if (savedApplicationId) {
        setFiles((current) => current.filter((file) => !completedFiles.includes(file)));
        await refresh();
      }
      setMessage(`Enregistrement incomplet : ${cause instanceof Error ? cause.message : 'erreur inconnue'}. Les pièces déjà transmises ont été conservées et retirées de la sélection; vérifie le dossier avant de réessayer.`);
    } finally { setBusy(false); }
  }

  async function openDocument(document: ApplicationDocument) {
    if (!supabase) return;
    const { data, error: signedError } = await supabase.storage.from(bucket).createSignedUrl(document.object_path, 60, { download: document.file_name });
    if (signedError || !data?.signedUrl) { setMessage('Ce justificatif ne peut pas être ouvert.'); return; }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  }

  if (!supabase) return <ConfigNotice fullPage />;
  const available: RequestedRole[] = (['parent', 'teacher'] as RequestedRole[]).filter((candidate) => !roles.includes(candidate));
  const currentStatus = teacherApplication ? applicationStatus(teacherApplication) : null;

  return <main className="role-request-page">
    <Link to={roles.includes('admin') ? '/admin' : roles.includes('teacher') ? '/teacher/dashboard' : roles.includes('parent') ? '/parent/dashboard' : roles.includes('student') ? '/dashboard' : '/'} className="role-back"><ArrowLeft size={16} /> Retour à mon espace</Link>
    <header className="role-request-heading"><span className="role-request-icon"><BriefcaseBusiness size={21} /></span><p className="eyebrow">Espaces eduschole</p><h1>Candidature enseignant et demandes de rôle</h1><p>Un nouveau parent choisit « Parent » à l’inscription puis associe l’élève avec son accord. Cette page sert aux candidatures enseignantes et aux demandes historiques d’ajout d’un rôle à un compte existant; aucune demande ne crée un lien parent-enfant.</p></header>
    {role === 'teacher' && <TeacherJourney status={currentStatus}/>}
    {roles.includes('admin') && <div className="phase2-notice phase2-notice-info"><CheckCircle2 size={18} /> Ce compte dispose déjà d’un accès administrateur. Aucun rôle admin ne peut être demandé depuis un formulaire public.</div>}
    {available.length > 0 && <form className="role-request-form" onSubmit={(event) => void submit(event)}>
      <label className="phase2-field">Espace demandé<select value={role} onChange={(event) => setRole(event.target.value as RequestedRole)}>{available.map((candidate) => <option key={candidate} value={candidate}>{candidate === 'parent' ? 'Parent · ajouter à ce compte' : 'Enseignant'}</option>)}</select></label>
      {role === 'parent' ? <div className="phase2-notice phase2-notice-info"><Users size={18} /> Cette demande ajoute un espace Parent à votre compte existant après examen administratif. Pour un compte parent indépendant, choisissez « Parent » à l’inscription. Dans les deux cas, cette demande ne lie aucun enfant : chaque liaison exige ensuite un code et le consentement de l’élève.</div> : <>
        {teacherApplication && <div className={`phase2-notice phase2-notice-${currentStatus === 'rejected' ? 'error' : 'info'}`}><Clock3 size={18} /><span>Statut : <strong>{currentStatus ? statusLabels[currentStatus] : 'En attente'}</strong>{teacherApplication.review_note ? ` · ${teacherApplication.review_note}` : ''}{currentStatus === 'changes_requested' ? ' Vous pouvez compléter puis soumettre à nouveau votre dossier.' : ''}</span></div>}
        {!canEditTeacher && <p className="phase2-help">Le dossier est en cours d’examen ou déjà accepté. Seule l’administration peut décider de la suite.</p>}
        <fieldset disabled={!canEditTeacher}><legend>Informations de candidature</legend>
          <p className="phase2-help">Compte : {[profile?.first_name, profile?.last_name].filter(Boolean).join(' ') || 'Nom non renseigné'} · {user?.email ?? 'Adresse de compte'}</p>
          <label className="phase2-field">Téléphone<input type="tel" autoComplete="tel" value={form.phone} onChange={(event) => update('phone', event.target.value)} maxLength={40} required /></label>
          <div className="phase2-form-grid"><label className="phase2-field">Ville<input value={form.city} onChange={(event) => update('city', event.target.value)} maxLength={120} required /></label><label className="phase2-field">Pays<input value={form.country} onChange={(event) => update('country', event.target.value)} maxLength={120} required /></label></div>
          <label className="phase2-field">Diplômes et qualifications<textarea value={form.degrees} onChange={(event) => update('degrees', event.target.value)} maxLength={2000} rows={3} required /></label>
          <label className="phase2-field">Spécialité<input value={form.specialty} onChange={(event) => update('specialty', event.target.value)} maxLength={300} required /></label>
          <label className="phase2-field">Expérience professionnelle<textarea value={form.experience} onChange={(event) => update('experience', event.target.value)} maxLength={3000} rows={4} /></label>
          <label className="phase2-field">Présentation professionnelle<textarea value={form.presentation} onChange={(event) => update('presentation', event.target.value)} maxLength={2000} rows={4} required placeholder="Parcours et approche pédagogique." /></label>
          <label className="phase2-field">Motivation<textarea value={form.motivation} onChange={(event) => update('motivation', event.target.value)} maxLength={3000} rows={4} required /></label>
          <label className="phase2-field">Matières enseignées (séparées par des virgules)<input value={form.subjects} onChange={(event) => update('subjects', event.target.value)} maxLength={1000} required placeholder="Mathématiques, sciences…" /></label>
          <label className="phase2-field">Niveaux concernés (séparés par des virgules)<input value={form.levels} onChange={(event) => update('levels', event.target.value)} maxLength={1000} required placeholder="Collège, lycée…" /></label>
          <label className="phase2-field">Diplômes et justificatifs (PDF, JPEG, PNG; 15 MiB maximum par fichier)<input type="file" multiple accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png" onChange={chooseFiles} /></label>
          <p className="phase2-help">Ces fichiers sont conservés dans un bucket privé de candidature distinct des dépôts pédagogiques; leur accès est limité au candidat et à l’administration.</p>
          {files.length > 0 && <ul className="phase2-list">{files.map((file, index) => <li key={`${file.name}-${index}`}><span><FileText size={16}/> {file.name} · {(file.size / 1024 / 1024).toFixed(1)} MiB</span><button type="button" className="phase2-button phase2-button-secondary" aria-label={`Retirer ${file.name}`} onClick={() => setFiles((current) => current.filter((_, fileIndex) => fileIndex !== index))}><Trash2 size={15}/></button></li>)}</ul>}
          <button className="phase2-button" type="submit" disabled={busy || !canEditTeacher}>{busy ? <Clock3 size={17}/> : <Send size={17}/ >}{busy ? 'Envoi…' : teacherApplication ? 'Enregistrer les compléments' : 'Soumettre ma candidature'}</button>
        </fieldset>
      </>}
      {message && <p className="phase2-notice" role="status">{message}</p>}
      {role === 'parent' && <button className="phase2-button" type="submit" disabled={busy}>{busy ? 'Envoi…' : 'Demander l’espace Parent supplémentaire'}</button>}
    </form>}
    <section className="phase2-card role-application-history"><h2>Mes demandes et historique</h2>{loading ? <p className="phase2-state">Chargement des demandes…</p> : error ? <p role="alert" className="phase2-alert phase2-alert-error">{error}</p> : !applications.length ? <p className="phase2-empty">Aucune demande enregistrée.</p> : <ul className="phase2-list">{applications.map((application) => {
      const status = application.requested_role === 'teacher' ? applicationStatus(application) : application.status;
      return <li key={application.id}><strong>{application.requested_role === 'parent' ? <><Users size={16} /> Parent</> : <><BriefcaseBusiness size={16} /> Enseignant</>} · {statusLabels[status as TeacherApplicationStatus] ?? status}</strong><span>Créée le {new Date(application.created_at).toLocaleDateString('fr-FR')}{application.review_note ? ` · Note : ${application.review_note}` : ''}</span></li>;
    })}</ul>}
    {teacherApplication && <><h3>Historique des décisions</h3>{reviews.length ? <ul className="phase2-list">{reviews.map((review) => <li key={review.id}><strong>{statusLabels[review.status]}</strong><span>{new Date(review.created_at).toLocaleString('fr-FR')}{review.note ? ` · ${review.note}` : ''}</span></li>)}</ul> : <p className="phase2-empty">Aucune décision enregistrée.</p>}<h3>Justificatifs déposés</h3>{documents.length ? <ul className="phase2-list">{documents.map((document) => <li key={document.id}><span>{document.file_name} · {(document.file_size / 1024 / 1024).toFixed(1)} MiB</span><button className="phase2-button phase2-button-secondary" type="button" onClick={() => void openDocument(document)}>Télécharger</button></li>)}</ul> : <p className="phase2-empty">Aucun justificatif déposé.</p>}</>}
    </section>
    <p className="role-application-footnote"><ShieldCheck size={16} /> Seul un administrateur peut activer le rôle Enseignant. Les candidatures et justificatifs n’ouvrent aucun accès enseignant.</p>
  </main>;
}
