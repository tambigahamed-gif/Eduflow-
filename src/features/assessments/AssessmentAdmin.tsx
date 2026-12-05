import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Archive, Check, Plus, Send } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { supabase } from '../../lib/supabase';
import type { AssessmentItemType, AssessmentKind, Database, Json } from '../../types/database';
import { LearningEmpty, LearningError, LearningLoading, LearningPage, LearningStatus } from '../learning/LearningCommon';

type Assessment = Database['public']['Tables']['assessments']['Row'];
type Item = Database['public']['Tables']['assessment_items']['Row'];
type CurriculumOption = { id: string; name: string };
type ReviewRow = {
  attemptId: string; attemptNumber: number; studentUserId: string; submittedAt: string | null;
  assessmentTitle: string; itemId: string; itemPrompt: string; points: number; response: Json;
};
const messageOf = (error: unknown) => error instanceof Error ? error.message : 'Une erreur est survenue.';
const checked = (error: { message: string } | null) => { if (error) throw new Error(error.message); };
const jsonObject = (value: Json | null): Record<string, Json | undefined> => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const responseText = (value: Json) => {
  const obj = jsonObject(value);
  if (typeof obj.text === 'string') return obj.text;
  if (typeof obj.option_id === 'string') return obj.option_id;
  if (Array.isArray(obj.option_ids)) return obj.option_ids.filter((x): x is string => typeof x === 'string').join(', ');
  return 'Réponse enregistrée';
};

export function AssessmentAdminPage() {
  const { user, roles, loading: authLoading, accountLoading } = useAuth();
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [systems, setSystems] = useState<CurriculumOption[]>([]);
  const [classes, setClasses] = useState<Array<CurriculumOption & { systemId: string }>>([]);
  const [subjects, setSubjects] = useState<Array<CurriculumOption & { systemId: string }>>([]);
  const [classSubjects, setClassSubjects] = useState<Array<{ class_id: string; subject_id: string }>>([]);
  const [series, setSeries] = useState<Array<CurriculumOption & { systemId: string }>>([]);
  const [classSeries, setClassSeries] = useState<Array<{ class_id: string; series_id: string }>>([]);
  const [chapters, setChapters] = useState<Array<CurriculumOption & { classId: string; subjectId: string }>>([]);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const [assessmentForm, setAssessmentForm] = useState({ systemId: '', classId: '', subjectId: '', chapterId: '', seriesId: '', title: '', description: '', kind: 'exercise' as AssessmentKind, duration: '', maxAttempts: '1' });
  const [itemForm, setItemForm] = useState({ prompt: '', type: 'single_choice' as AssessmentItemType, points: '1', options: '', answers: '' });
  const [gradeForm, setGradeForm] = useState<Record<string, { points: string; feedback: string }>>({});
  const client = supabase;
  const selected = assessments.find((row) => row.id === selectedId) ?? null;

  const reload = useCallback(() => setRevision((value) => value + 1), []);
  const loadItems = useCallback(async (id: string) => {
    if (!client || !id) { setItems([]); return; }
    const result = await client.from('assessment_items').select('*').eq('assessment_id', id).order('position').limit(200);
    if (result.error) throw result.error;
    setItems(result.data ?? []);
  }, [client]);

  useEffect(() => {
    if (authLoading || accountLoading || !client || !user || !roles.includes('admin')) return;
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true); setError('');
      void Promise.all([
      client.from('assessments').select('*').order('created_at', { ascending: false }).limit(100),
      client.from('education_systems').select('id,name').eq('is_active', true).order('name'),
      client.from('school_levels').select('id,education_system_id').eq('is_active', true),
      client.from('school_classes').select('id,name,school_level_id').eq('is_active', true).order('sort_order'),
      client.from('school_subjects').select('id,name,education_system_id').eq('is_active', true).order('name'),
      client.from('school_class_subjects').select('class_id,subject_id'),
      client.from('school_series').select('id,name,education_system_id').eq('is_active', true).order('name'),
      client.from('school_class_series').select('class_id,series_id'),
      client.from('school_chapters').select('id,title,class_id,subject_id').eq('is_active', true).order('sort_order'),
    ]).then(async ([assessmentResult, systemResult, levelResult, classResult, subjectResult, classSubjectResult, seriesResult, classSeriesResult, chapterResult]) => {
      const firstError = [assessmentResult.error, systemResult.error, levelResult.error, classResult.error, subjectResult.error, classSubjectResult.error, seriesResult.error, classSeriesResult.error, chapterResult.error].find(Boolean);
      if (firstError) throw firstError;
      const levelSystem = new Map((levelResult.data ?? []).map((row) => [row.id, row.education_system_id]));
      const classRows = (classResult.data ?? []).map((row) => ({ id: row.id, name: row.name, systemId: levelSystem.get(row.school_level_id) ?? '' }));
      if (!active) return;
      const rows = assessmentResult.data ?? [];
      setAssessments(rows);
      setSelectedId((current) => current && rows.some((row) => row.id === current) ? current : rows[0]?.id ?? '');
      setSystems(systemResult.data ?? []); setClasses(classRows);
      setSubjects((subjectResult.data ?? []).map((row) => ({ id: row.id, name: row.name, systemId: row.education_system_id })));
      setClassSubjects(classSubjectResult.data ?? []);
      setSeries((seriesResult.data ?? []).map((row) => ({ id: row.id, name: row.name, systemId: row.education_system_id })));
      setClassSeries(classSeriesResult.data ?? []);
      setChapters((chapterResult.data ?? []).map((row) => ({ id: row.id, name: row.title, classId: row.class_id, subjectId: row.subject_id })));
      const pendingResult = await client.from('assessment_attempts').select('id,assessment_id,student_user_id,attempt_number,submitted_at').eq('status', 'pending_review').order('submitted_at').limit(100);
      if (pendingResult.error) throw pendingResult.error;
      const pending = pendingResult.data ?? [];
      if (!pending.length) { setReviews([]); return; }
      const attemptIds = pending.map((row) => row.id); const assessmentIds = [...new Set(pending.map((row) => row.assessment_id))];
      const [answersResult, itemsResult, titlesResult] = await Promise.all([
        client.from('assessment_answers').select('attempt_id,item_id,response,is_correct').in('attempt_id', attemptIds),
        client.from('assessment_items').select('id,assessment_id,prompt,points,item_type').in('assessment_id', assessmentIds),
        client.from('assessments').select('id,title').in('id', assessmentIds),
      ]);
      const reviewError = answersResult.error ?? itemsResult.error ?? titlesResult.error;
      if (reviewError) throw reviewError;
      const reviewRows: ReviewRow[] = [];
      for (const attempt of pending) {
        for (const answer of answersResult.data ?? []) {
          if (answer.attempt_id !== attempt.id || answer.is_correct !== null) continue;
          const item = (itemsResult.data ?? []).find((row) => row.id === answer.item_id && row.item_type === 'short_text');
          const title = titlesResult.data?.find((row) => row.id === attempt.assessment_id)?.title;
          if (!item || !title) continue;
          reviewRows.push({ attemptId: attempt.id, attemptNumber: attempt.attempt_number, studentUserId: attempt.student_user_id,
            submittedAt: attempt.submitted_at, assessmentTitle: title, itemId: item.id, itemPrompt: item.prompt, points: item.points, response: answer.response });
        }
      }
      if (active) {
        setReviews(reviewRows);
        setGradeForm((current) => Object.fromEntries(reviewRows.map((row) => [row.itemId, current[row.itemId] ?? { points: '0', feedback: '' }])));
      }
      }).catch((cause: unknown) => { if (active) setError(messageOf(cause)); }).finally(() => { if (active) setLoading(false); });
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [accountLoading, authLoading, client, roles, user, revision]);

  useEffect(() => {
    let active = true;
    if (!selectedId || !client) return;
    const timer = window.setTimeout(() => {
      void loadItems(selectedId).catch((cause: unknown) => { if (active) setError(messageOf(cause)); });
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [client, loadItems, selectedId, revision]);

  const classesForSystem = useMemo(() => classes.filter((row) => row.systemId === assessmentForm.systemId), [classes, assessmentForm.systemId]);
  const subjectsForClass = useMemo(() => {
    const allowed = new Set(classSubjects.filter((row) => row.class_id === assessmentForm.classId).map((row) => row.subject_id));
    return subjects.filter((row) => row.systemId === assessmentForm.systemId && allowed.has(row.id));
  }, [assessmentForm.classId, assessmentForm.systemId, classSubjects, subjects]);
  const seriesForClass = useMemo(() => {
    const allowed = new Set(classSeries.filter((row) => row.class_id === assessmentForm.classId).map((row) => row.series_id));
    return series.filter((row) => row.systemId === assessmentForm.systemId && allowed.has(row.id));
  }, [assessmentForm.classId, assessmentForm.systemId, classSeries, series]);
  const chaptersForClass = chapters.filter((row) => row.classId === assessmentForm.classId && row.subjectId === assessmentForm.subjectId);

  const mutate = async (action: () => Promise<void>, success: string) => {
    setBusy(true); setError(''); setNotice('');
    try { await action(); setNotice(success); reload(); }
    catch (cause) { setError(messageOf(cause)); }
    finally { setBusy(false); }
  };

  const createAssessment = (event: FormEvent) => {
    event.preventDefault();
    void mutate(async () => {
      if (!client || !user) throw new Error('Une session administrateur est requise.');
      const { data, error: insertError } = await client.from('assessments').insert({
        education_system_id: assessmentForm.systemId, class_id: assessmentForm.classId, subject_id: assessmentForm.subjectId,
        chapter_id: assessmentForm.chapterId || null, series_id: assessmentForm.seriesId || null,
        title: assessmentForm.title.trim(), description: assessmentForm.description.trim(), kind: assessmentForm.kind,
        duration_minutes: assessmentForm.duration ? Number(assessmentForm.duration) : null,
        max_attempts: Number(assessmentForm.maxAttempts), created_by: user.id,
      }).select('id').single();
      checked(insertError);
      if (!data) throw new Error('L’évaluation n’a pas été créée.');
      setAssessmentForm((current) => ({ ...current, title: '', description: '' })); setSelectedId(data.id);
    }, 'Brouillon d’évaluation créé. Ajoute au moins une question avant publication.');
  };

  const addItem = (event: FormEvent) => {
    event.preventDefault();
    if (!selected || selected.status !== 'draft') return;
    void mutate(async () => {
      if (!client) throw new Error('Supabase n’est pas configuré.');
      const parsedOptions = itemForm.type === 'short_text' ? [] : itemForm.options.split('\n').map((line) => {
        const separator = line.indexOf('|');
        if (separator < 1) throw new Error('Chaque choix doit respecter le format identifiant|texte.');
        return { id: line.slice(0, separator).trim(), text: line.slice(separator + 1).trim() };
      }).filter((option) => option.id && option.text);
      if (itemForm.type !== 'short_text' && parsedOptions.length < 2) throw new Error('Ajoute au moins deux choix.');
      const answerValues = itemForm.answers.split('\n').map((value) => value.trim()).filter(Boolean);
      if (itemForm.type !== 'short_text' && !answerValues.length) throw new Error('Indique les identifiants des bonnes réponses, un par ligne.');
      if (itemForm.type === 'single_choice' && answerValues.length !== 1) throw new Error('Un QCM à réponse unique exige exactement une bonne réponse.');
      if (itemForm.type === 'short_text' && answerValues.length === 0) {
        // Empty accepted answers mean the response will be routed to a human reviewer.
      }
      const position = items.reduce((largest, item) => Math.max(largest, item.position), -1) + 1;
      const { data, error: itemError } = await client.from('assessment_items').insert({
        assessment_id: selected.id, position, prompt: itemForm.prompt.trim(), item_type: itemForm.type,
        options: parsedOptions as unknown as Json, points: Number(itemForm.points),
      }).select('id').single();
      checked(itemError);
      if (!data) throw new Error('La question n’a pas été créée.');
      const { error: keyError } = await client.from('assessment_answer_keys').insert({ item_id: data.id,
        correct_option_ids: itemForm.type === 'short_text' ? [] : answerValues,
        accepted_texts: itemForm.type === 'short_text' ? answerValues : [],
      });
      if (keyError) { await client.from('assessment_items').delete().eq('id', data.id); throw keyError; }
      setItemForm({ prompt: '', type: itemForm.type, points: '1', options: '', answers: '' });
      await loadItems(selected.id);
    }, 'Question et corrigé enregistrés dans le brouillon.');
  };

  const changeStatus = (row: Assessment, publish: boolean) => void mutate(async () => {
    if (!client) throw new Error('Supabase n’est pas configuré.');
    const { error: result } = await client.rpc('phase4_admin_set_assessment_status', { p_assessment_id: row.id, p_publish: publish });
    checked(result);
  }, publish ? 'Évaluation publiée pour les élèves correspondants.' : 'Évaluation archivée; les tentatives existantes sont conservées.');

  const deleteItem = (itemId: string) => void mutate(async () => {
    if (!client) throw new Error('Supabase n’est pas configuré.');
    const { error: result } = await client.from('assessment_items').delete().eq('id', itemId);
    checked(result);
    if (selected) await loadItems(selected.id);
  }, 'Question supprimée du brouillon.');

  const grade = (row: ReviewRow) => void mutate(async () => {
    if (!client) throw new Error('Supabase n’est pas configuré.');
    const form = gradeForm[row.itemId] ?? { points: '0', feedback: '' };
    const { error: result } = await client.rpc('phase4_admin_grade_short_answer', {
      p_attempt_id: row.attemptId, p_item_id: row.itemId, p_points: Number(form.points), p_feedback: form.feedback.trim() || null,
    });
    checked(result);
  }, 'Correction enregistrée. Le résultat final est ajouté aux rapports lorsque toutes les réponses courtes sont corrigées.');

  if (authLoading || accountLoading) return <LearningPage title="Évaluations"><LearningLoading /></LearningPage>;
  if (!client) return <LearningPage title="Évaluations"><LearningError message="Supabase n’est pas configuré; aucun contenu fictif n’est affiché." /></LearningPage>;
  if (!user || !roles.includes('admin')) return <LearningPage title="Évaluations"><LearningError message="Accès réservé à un compte administrateur autorisé." /></LearningPage>;
  return <LearningPage title="Évaluations et examens" description="Créer des exercices et examens, gérer leurs corrigés privés et corriger les réponses courtes. La publication et la notation sont contrôlées par des RPC serveur.">
    {error && <LearningError message={error} />}{notice && <p className="learning-inline-success" role="status"><Check size={16} /> {notice}</p>}
    {loading ? <LearningLoading /> : <>
      <section className="learning-admin-section"><h2>Créer une évaluation</h2><form className="learning-form learning-form-grid" onSubmit={createAssessment}>
        <label>Système éducatif<select required value={assessmentForm.systemId} onChange={(e) => setAssessmentForm({ ...assessmentForm, systemId: e.target.value, classId: '', subjectId: '', seriesId: '', chapterId: '' })}><option value="">Choisir un système</option>{systems.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
        <label>Classe<select required value={assessmentForm.classId} onChange={(e) => setAssessmentForm({ ...assessmentForm, classId: e.target.value, subjectId: '', seriesId: '', chapterId: '' })}><option value="">Choisir une classe</option>{classesForSystem.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
        <label>Matière<select required value={assessmentForm.subjectId} onChange={(e) => setAssessmentForm({ ...assessmentForm, subjectId: e.target.value, chapterId: '' })}><option value="">Choisir une matière</option>{subjectsForClass.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
        <label>Chapitre facultatif<select value={assessmentForm.chapterId} onChange={(e) => setAssessmentForm({ ...assessmentForm, chapterId: e.target.value })}><option value="">Aucun chapitre</option>{chaptersForClass.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
        <label>Série facultative<select value={assessmentForm.seriesId} onChange={(e) => setAssessmentForm({ ...assessmentForm, seriesId: e.target.value })}><option value="">Toutes les séries</option>{seriesForClass.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
        <label>Type<select value={assessmentForm.kind} onChange={(e) => setAssessmentForm({ ...assessmentForm, kind: e.target.value as AssessmentKind })}><option value="exercise">Exercice noté</option><option value="exam">Examen</option></select></label>
        <label>Titre<input required maxLength={200} value={assessmentForm.title} onChange={(e) => setAssessmentForm({ ...assessmentForm, title: e.target.value })} /></label>
        <label>Durée en minutes (facultatif)<input type="number" min="1" max="240" value={assessmentForm.duration} onChange={(e) => setAssessmentForm({ ...assessmentForm, duration: e.target.value })} /></label>
        <label>Nombre maximal de tentatives<input type="number" required min="1" max="10" value={assessmentForm.maxAttempts} onChange={(e) => setAssessmentForm({ ...assessmentForm, maxAttempts: e.target.value })} /></label>
        <label className="learning-form-wide">Consignes<textarea maxLength={3000} value={assessmentForm.description} onChange={(e) => setAssessmentForm({ ...assessmentForm, description: e.target.value })} /></label>
        <button className="phase2-button learning-form-wide" disabled={busy}><Plus size={16} /> Créer le brouillon</button>
      </form></section>
      <section className="learning-admin-section"><h2>Brouillons et évaluations publiées</h2>
        {assessments.length === 0 ? <LearningEmpty title="Aucune évaluation" description="Crée un brouillon et ajoute des questions structurées pour commencer." /> : <div className="learning-assessment-list">{assessments.map((row) => <article className={`learning-admin-row${selectedId === row.id ? ' is-selected' : ''}`} key={row.id}>
          <button className="learning-admin-select" type="button" onClick={() => setSelectedId(row.id)}><strong>{row.title}</strong><small>{row.kind === 'exam' ? 'Examen' : 'Exercice'} · {row.id}</small></button>
          <LearningStatus status={row.status} />
          <div className="learning-admin-actions">{row.status === 'draft' && <button className="phase2-button" type="button" disabled={busy || items.length === 0 || selectedId !== row.id} onClick={() => changeStatus(row, true)}><Send size={15} /> Publier</button>}{row.status === 'published' && <button className="phase2-button phase2-button-secondary" type="button" disabled={busy} onClick={() => changeStatus(row, false)}><Archive size={15} /> Archiver</button>}</div>
        </article>)}</div>}
      </section>
      {selected && <section className="learning-admin-section"><h2>Questions · {selected.title}</h2>
        {items.length > 0 && <ol className="learning-admin-list">{items.map((item) => <li key={item.id}><span><strong>{item.position + 1}. {item.prompt}</strong><small>{item.item_type} · {item.points} point(s)</small></span>{selected.status === 'draft' && <button className="phase2-button phase2-button-secondary" type="button" disabled={busy} onClick={() => deleteItem(item.id)}>Supprimer</button>}</li>)}</ol>}
        {selected.status === 'draft' ? <form className="learning-form" onSubmit={addItem}>
          <h3>Ajouter une question</h3><label>Énoncé<textarea required maxLength={4000} value={itemForm.prompt} onChange={(e) => setItemForm({ ...itemForm, prompt: e.target.value })} /></label>
          <div className="learning-form-grid"><label>Type de question<select value={itemForm.type} onChange={(e) => setItemForm({ ...itemForm, type: e.target.value as AssessmentItemType, options: '', answers: '' })}><option value="single_choice">QCM · réponse unique</option><option value="multiple_choice">QCM · réponses multiples</option><option value="short_text">Réponse courte</option></select></label><label>Points<input type="number" min="0.01" max="1000" step="0.01" required value={itemForm.points} onChange={(e) => setItemForm({ ...itemForm, points: e.target.value })} /></label></div>
          {itemForm.type !== 'short_text' && <label>Choix (un par ligne : identifiant|texte)<textarea required placeholder={'a|Première réponse\nb|Deuxième réponse'} value={itemForm.options} onChange={(e) => setItemForm({ ...itemForm, options: e.target.value })} /></label>}
          <label>{itemForm.type === 'short_text' ? 'Réponses acceptées (une par ligne; laisser vide pour correction manuelle)' : 'Identifiant(s) correct(s), un par ligne'}<textarea placeholder={itemForm.type === 'short_text' ? 'Réponse correcte' : 'a'} value={itemForm.answers} onChange={(e) => setItemForm({ ...itemForm, answers: e.target.value })} /></label>
          <button className="phase2-button" disabled={busy}><Plus size={16} /> Ajouter la question</button>
        </form> : <p>Le contenu publié est verrouillé pour préserver les tentatives déjà commencées. Archive l’évaluation pour empêcher de nouvelles tentatives.</p>}
      </section>}
      <section className="learning-admin-section"><h2>Réponses courtes à corriger ({reviews.length})</h2>
        {reviews.length === 0 ? <p>Aucune réponse courte n’attend de correction.</p> : <div className="learning-review-list">{reviews.map((row) => <article className="learning-content-section" key={`${row.attemptId}:${row.itemId}`}>
          <p><strong>{row.assessmentTitle}</strong> · Tentative {row.attemptNumber} · Élève {row.studentUserId.slice(0, 8)}…</p><h3>{row.itemPrompt}</h3><blockquote>{responseText(row.response)}</blockquote>
          <form className="learning-form" onSubmit={(event) => { event.preventDefault(); grade(row); }}><div className="learning-form-grid"><label>Points attribués<input type="number" min="0" max={row.points} step="0.01" required value={gradeForm[row.itemId]?.points ?? '0'} onChange={(e) => setGradeForm((current) => ({ ...current, [row.itemId]: { ...(current[row.itemId] ?? { points: '0', feedback: '' }), points: e.target.value } }))} /><small>Maximum : {row.points}</small></label><label>Retour (facultatif)<textarea maxLength={2000} value={gradeForm[row.itemId]?.feedback ?? ''} onChange={(e) => setGradeForm((current) => ({ ...current, [row.itemId]: { ...(current[row.itemId] ?? { points: '0', feedback: '' }), feedback: e.target.value } }))} /></label></div><button className="phase2-button" disabled={busy}><Check size={16} /> Enregistrer la correction</button></form>
        </article>)}</div>}
      </section>
    </>}
  </LearningPage>;
}
