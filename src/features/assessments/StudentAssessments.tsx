import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ClipboardCheck, Clock3, Send } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { supabase } from '../../lib/supabase';
import type { AssessmentItemType, Json } from '../../types/database';
import { LearningEmpty, LearningError, LearningLoading, LearningPage } from '../learning/LearningCommon';

type AssessmentCard = {
  id: string;
  title: string;
  description: string;
  kind: 'exercise' | 'exam';
  duration_minutes: number | null;
  max_attempts: number;
  subject_id: string;
};
type Choice = { id: string; text: string };
type AttemptItem = {
  id: string;
  position: number;
  prompt: string;
  item_type: AssessmentItemType;
  options: Choice[];
  points: number;
  response: Json | null;
  is_correct: boolean | null;
  points_awarded: number | null;
  reviewer_feedback: string | null;
};
type AttemptPayload = {
  id: string;
  assessment_id: string;
  title: string;
  description: string;
  kind: 'exercise' | 'exam';
  status: 'in_progress' | 'pending_review' | 'graded';
  attempt_number: number;
  started_at: string;
  submitted_at: string | null;
  duration_minutes: number | null;
  score: number | null;
  score_max: number | null;
  manual_review_count: number;
  items: AttemptItem[];
};
const optionIdsFrom = (response: Json | null) => response && typeof response === 'object' && !Array.isArray(response) && Array.isArray(response.option_ids)
  ? response.option_ids.filter((value): value is string => typeof value === 'string') : [];
const messageOf = (error: unknown) => error instanceof Error ? error.message : 'Une erreur est survenue. Réessaie.';

export function StudentAssessmentsPage() {
  const { studentProfile, accountLoading } = useAuth();
  const navigate = useNavigate();
  const [rows, setRows] = useState<AssessmentCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const systemId = studentProfile?.education_system_id ?? null;
  const classId = studentProfile?.class_id ?? null;
  const seriesId = studentProfile?.series_id ?? null;

  const load = useCallback(async () => {
    const client = supabase;
    if (!client || !systemId || !classId) { setRows([]); setLoading(false); return; }
    setLoading(true); setError('');
    let query = client.from('assessments').select('id,title,description,kind,duration_minutes,max_attempts,subject_id')
      .eq('education_system_id', systemId)
      .eq('class_id', classId).eq('status', 'published');
    if (seriesId) query = query.or(`series_id.is.null,series_id.eq.${seriesId}`);
    const result = await query.order('published_at', { ascending: false }).limit(100);
    if (result.error) setError(result.error.message);
    setRows((result.data ?? []) as AssessmentCard[]);
    setLoading(false);
  }, [classId, seriesId, systemId]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const begin = async (assessmentId: string) => {
    const client = supabase;
    if (!client || busyId) return;
    setBusyId(assessmentId); setError('');
    const result = await client.rpc('phase4_start_attempt', { p_assessment_id: assessmentId });
    setBusyId('');
    if (result.error || !result.data) { setError(result.error?.message ?? 'Impossible de démarrer cette évaluation.'); return; }
    navigate(`/assessments/${assessmentId}/attempts/${result.data}`);
  };

  if (accountLoading) return <LearningPage title="Évaluations"><LearningLoading /></LearningPage>;
  if (!studentProfile) return <LearningPage title="Évaluations"><LearningEmpty title="Profil étudiant requis" description="Configure d’abord ton parcours scolaire pour voir les évaluations correspondant à ta classe." /></LearningPage>;
  if (!supabase) return <LearningPage title="Évaluations"><LearningError message="Supabase n’est pas configuré; aucune évaluation n’est simulée." /></LearningPage>;
  return <LearningPage title="Exercices et examens" description="Évaluations publiées pour ton parcours scolaire. Les réponses et les scores sont vérifiés par la base, pas par ton navigateur.">
    {error && <LearningError message={error} retry={() => void load()} />}
    {loading ? <LearningLoading /> : rows.length === 0 ? <LearningEmpty title="Aucune évaluation publiée" description="Les exercices notés et examens apparaîtront ici lorsqu’ils auront été préparés et publiés par l’administration." /> : <div className="learning-grid">
      {rows.map((row) => <article className="learning-card" key={row.id}>
        <div className="learning-card-top"><span className="learning-card-icon"><ClipboardCheck size={20} /></span><span className="learning-chip">{row.kind === 'exam' ? 'Examen' : 'Exercice'}</span></div>
        <h2>{row.title}</h2><p>{row.description || 'Aucune consigne complémentaire.'}</p>
        <div className="learning-card-meta"><span className="learning-chip">{row.duration_minutes ? `${row.duration_minutes} min` : 'Sans limite de temps'}</span><span className="learning-chip">Jusqu’à {row.max_attempts} tentative(s)</span></div>
        <div className="learning-card-footer"><span>Évaluation publiée</span><button className="phase2-button" type="button" disabled={busyId === row.id} onClick={() => void begin(row.id)}>{busyId === row.id ? 'Ouverture…' : 'Commencer / reprendre'}</button></div>
      </article>)}
    </div>}
  </LearningPage>;
}

export function StudentAssessmentAttemptPage() {
  const { assessmentId = '', attemptId = '' } = useParams();
  const [attempt, setAttempt] = useState<AttemptPayload | null>(null);
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState(0);
  const [revision, setRevision] = useState(0);
  const pendingSaves = useRef(new Map<string, Json>());
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const saveTimer = useRef<number | null>(null);

  const reload = useCallback(async () => {
    const client = supabase;
    if (!client || !attemptId) { setLoading(false); setError('Supabase ou identifiant de tentative manquant.'); return; }
    setLoading(true); setError('');
    const result = await client.rpc('phase4_get_attempt', { p_attempt_id: attemptId });
    if (result.error) { setError(result.error.message); setAttempt(null); setLoading(false); return; }
    const value = result.data as unknown as AttemptPayload;
    if (!value || value.assessment_id !== assessmentId || !Array.isArray(value.items)) {
      setError('Cette tentative est introuvable ou ne correspond pas à l’évaluation.'); setAttempt(null); setLoading(false); return;
    }
    setAttempt(value);
    const restored: Record<string, string | string[]> = {};
    for (const item of value.items) {
      if (!item.response || typeof item.response !== 'object' || Array.isArray(item.response)) continue;
      if (typeof item.response.option_id === 'string') restored[item.id] = item.response.option_id;
      else if (Array.isArray(item.response.option_ids)) restored[item.id] = optionIdsFrom(item.response);
      else if (typeof item.response.text === 'string') restored[item.id] = item.response.text;
    }
    setAnswers(restored);
    setLoading(false);
  }, [assessmentId, attemptId]);
  useEffect(() => {
    const timer = window.setTimeout(() => { void reload(); }, 0);
    return () => window.clearTimeout(timer);
  }, [reload, revision]);
  useEffect(() => {
    const initial = window.setTimeout(() => setNow(Date.now()), 0);
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { window.clearTimeout(initial); window.clearInterval(timer); };
  }, []);

  const deadline = useMemo(() => attempt?.duration_minutes ? new Date(attempt.started_at).getTime() + attempt.duration_minutes * 60_000 : null, [attempt]);
  const secondsLeft = deadline === null ? null : Math.max(0, Math.ceil((deadline - now) / 1000));

  const flushAnswers = useCallback(async () => {
    if (saveTimer.current !== null) { window.clearTimeout(saveTimer.current); saveTimer.current = null; }
    const batch = [...pendingSaves.current.entries()];
    pendingSaves.current.clear();
    for (const [itemId, response] of batch) {
      saveQueue.current = saveQueue.current.then(async () => {
        const client = supabase;
        if (!client) throw new Error('Supabase n’est pas configuré.');
        const result = await client.rpc('phase4_save_answer', { p_attempt_id: attemptId, p_item_id: itemId, p_response: response });
        if (result.error) {
          if (!pendingSaves.current.has(itemId)) pendingSaves.current.set(itemId, response);
          throw result.error;
        }
        setError('');
      }).catch((cause: unknown) => { setError(messageOf(cause)); });
    }
    await saveQueue.current;
    if (pendingSaves.current.size > 0) setError((current) => current || 'Une réponse n’a pas pu être enregistrée. Vérifie ta connexion puis réessaie.');
    return pendingSaves.current.size === 0;
  }, [attemptId]);

  const saveAnswer = (item: AttemptItem, value: string | string[]) => {
    if (!supabase || busy) return;
    setAnswers((current) => ({ ...current, [item.id]: value }));
    const response: Json = item.item_type === 'single_choice' ? { option_id: value as string }
      : item.item_type === 'multiple_choice' ? { option_ids: value as string[] }
        : { text: value as string };
    pendingSaves.current.set(item.id, response);
    if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => { void flushAnswers(); }, 400);
  };

  const submit = useCallback(async (automatic = false) => {
    const client = supabase;
    if (!client || busy || attempt?.status !== 'in_progress') return;
    if (!automatic && !window.confirm('Soumettre cette évaluation ? Tes réponses ne pourront plus être modifiées.')) return;
    setBusy(true); setError('');
    const answersSaved = await flushAnswers();
    if (!answersSaved && !automatic) { setBusy(false); return; }
    const result = await client.rpc('phase4_submit_attempt', { p_attempt_id: attemptId });
    setBusy(false);
    if (result.error) setError(result.error.message);
    else { setError(''); setRevision((value) => value + 1); }
  }, [attempt?.status, attemptId, busy, flushAnswers]);

  useEffect(() => {
    if (secondsLeft !== 0 || attempt?.status !== 'in_progress' || busy) return;
    const timer = window.setTimeout(() => { void submit(true); }, 0);
    return () => window.clearTimeout(timer);
  }, [secondsLeft, attempt?.status, busy, submit]);

  if (loading) return <LearningPage title="Tentative"><LearningLoading /></LearningPage>;
  if (error && !attempt) return <LearningPage title="Tentative"><LearningError message={error} /><Link to="/assessments">Retour aux évaluations</Link></LearningPage>;
  if (!attempt) return <LearningPage title="Tentative"><LearningEmpty title="Tentative indisponible" description="La tentative n’existe pas ou n’est pas accessible à ce compte." /></LearningPage>;
  const editable = attempt.status === 'in_progress';
  return <LearningPage title={attempt.title} description={attempt.description} actions={<Link className="phase2-button phase2-button-secondary" to="/assessments">Toutes les évaluations</Link>}>
    {error && <LearningError message={error} />}
    {editable && <div className="phase2-notice" role="status"><Clock3 size={17} />{secondsLeft === null ? 'Réponds aux questions puis soumets ta tentative.' : `Temps restant : ${Math.floor(secondsLeft / 60)} min ${String(secondsLeft % 60).padStart(2, '0')} s.`}</div>}
    {!editable && <section className="learning-admin-section"><h2>{attempt.status === 'pending_review' ? 'Correction en cours' : 'Résultat'}</h2>
      {attempt.status === 'pending_review' ? <p>{attempt.manual_review_count} réponse(s) courte(s) attendent une correction par l’équipe pédagogique. Le résultat final sera disponible après cette revue.</p>
        : attempt.score !== null && attempt.score_max !== null ? <p><strong>Score : {attempt.score} / {attempt.score_max}</strong></p>
          : <p>Cette tentative est terminée. Le score n’est pas affiché pour cette évaluation.</p>}
    </section>}
    <div className="learning-assessment-items">
      {attempt.items.map((item, index) => <section className="learning-content-section" key={item.id}>
        <h2>Question {index + 1} <span className="learning-chip">{item.points} pt{item.points === 1 ? '' : 's'}</span></h2>
        <p>{item.prompt}</p>
        {item.item_type === 'single_choice' && <fieldset className="learning-answer-options"><legend>Choisis une réponse</legend>{item.options.map((option) => <label key={option.id}><input type="radio" name={`answer-${item.id}`} value={option.id} disabled={!editable || busy} checked={answers[item.id] === option.id} onChange={() => void saveAnswer(item, option.id)} />{option.text}</label>)}</fieldset>}
        {item.item_type === 'multiple_choice' && <fieldset className="learning-answer-options"><legend>Choisis une ou plusieurs réponses</legend>{item.options.map((option) => {
          const selected = Array.isArray(answers[item.id]) ? answers[item.id] as string[] : [];
          return <label key={option.id}><input type="checkbox" value={option.id} disabled={!editable || busy} checked={selected.includes(option.id)} onChange={(event) => void saveAnswer(item, event.target.checked ? [...selected, option.id] : selected.filter((id) => id !== option.id))} />{option.text}</label>;
        })}</fieldset>}
        {item.item_type === 'short_text' && <label className="learning-answer-text">Ta réponse<textarea maxLength={5000} disabled={!editable || busy} value={typeof answers[item.id] === 'string' ? answers[item.id] as string : ''} onChange={(event) => void saveAnswer(item, event.target.value)} /></label>}
        {!editable && item.is_correct !== null && <p className={item.is_correct ? 'learning-inline-success' : 'learning-inline-error'}>{item.is_correct ? 'Réponse correcte' : 'Réponse incorrecte'}{item.points_awarded !== null ? ` · ${item.points_awarded} / ${item.points} point(s)` : ''}</p>}
        {!editable && item.reviewer_feedback && <p>{item.reviewer_feedback}</p>}
      </section>)}
    </div>
    {editable && <button className="phase2-button" type="button" disabled={busy} onClick={() => void submit()}><Send size={16} />{busy ? 'Soumission…' : 'Soumettre mes réponses'}</button>}
    <p className="phase2-help">Les corrigés ne sont jamais envoyés à ton navigateur. Les réponses sont enregistrées par le serveur; une réponse courte peut nécessiter une correction humaine.</p>
  </LearningPage>;
}
