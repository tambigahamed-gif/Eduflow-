import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, Plus } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { supabase } from '../../lib/supabase';
import type { AssessmentItemType, Database, Json } from '../../types/database';
import { LearningEmpty, LearningError, LearningLoading, LearningPage, LearningStatus } from '../learning/LearningCommon';

type Assessment = Database['public']['Tables']['assessments']['Row'];
type Item = Database['public']['Tables']['assessment_items']['Row'];
const messageOf = (error: unknown) => error instanceof Error ? error.message : 'Une erreur est survenue.';
const checked = (error: { message: string } | null) => { if (error) throw new Error(error.message); };

export function TeacherAssessmentsPage() {
  const { user, roles, loading: authLoading, accountLoading } = useAuth();
  const [rows, setRows] = useState<Assessment[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [systems, setSystems] = useState<Array<{ id: string; name: string }>>([]);
  const [classes, setClasses] = useState<Array<{ id: string; name: string; systemId: string }>>([]);
  const [subjects, setSubjects] = useState<Array<{ id: string; name: string; systemId: string }>>([]);
  const [selected, setSelected] = useState('');
  const [form, setForm] = useState({ system: '', classId: '', subject: '', title: '', description: '', kind: 'exercise' as 'exercise' | 'exam' });
  const [question, setQuestion] = useState({ prompt: '', type: 'single_choice' as AssessmentItemType, points: '1', options: '', answers: '' });
  const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [revision, setRevision] = useState(0);
  const row = rows.find((candidate) => candidate.id === selected) ?? null;

  const reload = useCallback(() => setRevision((v) => v + 1), []);
  const loadItems = useCallback(async (id: string) => {
    if (!supabase || !id) { setItems([]); return; }
    const result = await supabase.from('assessment_items').select('*').eq('assessment_id', id).order('position');
    if (result.error) throw result.error;
    setItems(result.data ?? []);
  }, []);
  useEffect(() => {
    if (authLoading || accountLoading || !supabase || !user || !roles.includes('teacher')) return;
    let alive = true;
    void Promise.all([
      supabase.from('assessments').select('*').order('created_at', { ascending: false }).limit(100),
      supabase.from('education_systems').select('id,name').eq('is_active', true).order('name'),
      supabase.from('school_levels').select('id,education_system_id').eq('is_active', true),
      supabase.from('school_classes').select('id,name,school_level_id').eq('is_active', true).order('sort_order'),
      supabase.from('school_subjects').select('id,name,education_system_id').eq('is_active', true).order('name'),
    ]).then(([assessmentResult, systemResult, levelResult, classResult, subjectResult]) => {
      const failure = assessmentResult.error ?? systemResult.error ?? levelResult.error ?? classResult.error ?? subjectResult.error;
      if (failure) throw failure;
      const levels = new Map((levelResult.data ?? []).map((v) => [v.id, v.education_system_id]));
      if (!alive) return;
      setRows(assessmentResult.data ?? []); setSelected((current) => current && assessmentResult.data?.some((v) => v.id === current) ? current : assessmentResult.data?.[0]?.id ?? '');
      setSystems(systemResult.data ?? []); setClasses((classResult.data ?? []).map((v) => ({ id: v.id, name: v.name, systemId: levels.get(v.school_level_id) ?? '' })));
      setSubjects((subjectResult.data ?? []).map((v) => ({ id: v.id, name: v.name, systemId: v.education_system_id })));
    }).catch((cause: unknown) => { if (alive) setError(messageOf(cause)); }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [authLoading, accountLoading, user, roles, revision]);
  useEffect(() => { let alive = true; const timer = window.setTimeout(() => { if (selected && supabase) void loadItems(selected).catch((cause: unknown) => { if (alive) setError(messageOf(cause)); }); }, 0); return () => { alive = false; window.clearTimeout(timer); }; }, [selected, revision, loadItems]);

  const mutate = async (action: () => Promise<void>, success: string) => { setBusy(true); setError(''); setNotice(''); try { await action(); setNotice(success); reload(); } catch (cause) { setError(messageOf(cause)); } finally { setBusy(false); } };
  const create = (event: FormEvent) => { event.preventDefault(); void mutate(async () => {
    if (!supabase || !user) throw new Error('Session enseignant requise.');
    const result = await supabase.from('assessments').insert({ education_system_id: form.system, class_id: form.classId, subject_id: form.subject, title: form.title.trim(), description: form.description.trim(), kind: form.kind, created_by: user.id }).select('id').single();
    checked(result.error); if (!result.data) throw new Error('Brouillon non créé.'); setSelected(result.data.id); setForm((v) => ({ ...v, title: '', description: '' }));
  }, 'Brouillon créé. Ajoute tes questions; seule l’administration peut le publier.'); };
  const addItem = (event: FormEvent) => { event.preventDefault(); if (!row || row.status !== 'draft') return; void mutate(async () => {
    if (!supabase) throw new Error('Supabase non configuré.');
    const options = question.type === 'short_text' ? [] : question.options.split('\n').map((line) => { const at = line.indexOf('|'); if (at < 1) throw new Error('Format requis : identifiant|texte.'); return { id: line.slice(0, at).trim(), text: line.slice(at + 1).trim() }; }).filter((v) => v.id && v.text);
    const answers = question.answers.split('\n').map((v) => v.trim()).filter(Boolean);
    if (question.type !== 'short_text' && options.length < 2) throw new Error('Ajoute au moins deux choix.');
    if (question.type !== 'short_text' && !answers.length) throw new Error('Indique les identifiants des réponses correctes.');
    if (question.type === 'single_choice' && answers.length !== 1) throw new Error('Une seule bonne réponse est requise.');
    const inserted = await supabase.from('assessment_items').insert({ assessment_id: row.id, position: items.reduce((max, v) => Math.max(max, v.position), -1) + 1, prompt: question.prompt.trim(), item_type: question.type, options: options as unknown as Json, points: Number(question.points) }).select('id').single();
    checked(inserted.error); if (!inserted.data) throw new Error('Question non créée.');
    const key = await supabase.from('assessment_answer_keys').insert({ item_id: inserted.data.id, correct_option_ids: question.type === 'short_text' ? [] : answers, accepted_texts: question.type === 'short_text' ? answers : [] });
    if (key.error) { await supabase.from('assessment_items').delete().eq('id', inserted.data.id); throw key.error; }
    setQuestion((v) => ({ ...v, prompt: '', options: '', answers: '' })); await loadItems(row.id);
  }, 'Question ajoutée au brouillon.'); };
  const removeItem = (id: string) => void mutate(async () => { if (!supabase) throw new Error('Supabase non configuré.'); const result = await supabase.from('assessment_items').delete().eq('id', id); checked(result.error); if (row) await loadItems(row.id); }, 'Question supprimée.');

  if (authLoading || accountLoading) return <LearningPage title="Mes évaluations"><LearningLoading /></LearningPage>;
  if (!supabase) return <LearningPage title="Mes évaluations"><LearningError message="Supabase n’est pas configuré." /></LearningPage>;
  if (!user || !roles.includes('teacher')) return <LearningPage title="Mes évaluations"><LearningError message="Accès réservé aux enseignants." /></LearningPage>;
  return <LearningPage title="Mes évaluations" description="Crée et prépare tes exercices dans le moteur d’évaluations Phase 4. La publication et les corrigés restent réservés à l’administration.">
    {error && <LearningError message={error} />}{notice && <p className="learning-inline-success" role="status"><Check size={16} /> {notice}</p>}
    {loading ? <LearningLoading /> : <>
      <section className="learning-admin-section"><h2>Créer un brouillon</h2><form className="learning-form learning-form-grid" onSubmit={create}>
        <label>Système éducatif<select required value={form.system} onChange={(e) => setForm({ ...form, system: e.target.value, classId: '', subject: '' })}><option value="">Choisir</option>{systems.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
        <label>Classe<select required value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value })}><option value="">Choisir</option>{classes.filter((v) => v.systemId === form.system).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
        <label>Matière<select required value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })}><option value="">Choisir</option>{subjects.filter((v) => v.systemId === form.system).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
        <label>Type<select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as 'exercise' | 'exam' })}><option value="exercise">Exercice</option><option value="exam">Examen</option></select></label>
        <label>Titre<input required maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label><label className="learning-form-wide">Consignes<textarea maxLength={3000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
        <button className="phase2-button learning-form-wide" disabled={busy}><Plus size={16} /> Créer le brouillon</button>
      </form></section>
      <section className="learning-admin-section"><h2>Mes contenus</h2>{rows.length ? <div className="learning-assessment-list">{rows.map((v) => <article className={`learning-admin-row${selected === v.id ? ' is-selected' : ''}`} key={v.id}><button className="learning-admin-select" type="button" onClick={() => setSelected(v.id)}><strong>{v.title}</strong><small>{v.kind === 'exam' ? 'Examen' : 'Exercice'}</small></button><LearningStatus status={v.status} /></article>)}</div> : <LearningEmpty title="Aucune évaluation" description="Tes brouillons et évaluations publiées apparaîtront ici." />}</section>
      {row && <section className="learning-admin-section"><h2>Questions · {row.title}</h2>{items.length > 0 && <ol className="learning-admin-list">{items.map((v) => <li key={v.id}><span><strong>{v.position + 1}. {v.prompt}</strong><small>{v.item_type} · {v.points} point(s)</small></span>{row.status === 'draft' && <button className="phase2-button phase2-button-secondary" type="button" disabled={busy} onClick={() => removeItem(v.id)}>Supprimer</button>}</li>)}</ol>}{row.status === 'draft' ? <form className="learning-form" onSubmit={addItem}><h3>Ajouter une question</h3><label>Énoncé<textarea required maxLength={4000} value={question.prompt} onChange={(e) => setQuestion({ ...question, prompt: e.target.value })} /></label><div className="learning-form-grid"><label>Type<select value={question.type} onChange={(e) => setQuestion({ ...question, type: e.target.value as AssessmentItemType, options: '', answers: '' })}><option value="single_choice">QCM · réponse unique</option><option value="multiple_choice">QCM · réponses multiples</option><option value="short_text">Réponse courte</option></select></label><label>Points<input type="number" min="0.01" max="1000" step="0.01" required value={question.points} onChange={(e) => setQuestion({ ...question, points: e.target.value })} /></label></div>{question.type !== 'short_text' && <label>Choix (un par ligne : identifiant|texte)<textarea required value={question.options} onChange={(e) => setQuestion({ ...question, options: e.target.value })} /></label>}<label>{question.type === 'short_text' ? 'Réponses acceptées (laisser vide pour correction manuelle)' : 'Identifiants des réponses correctes'}<textarea value={question.answers} onChange={(e) => setQuestion({ ...question, answers: e.target.value })} /></label><button className="phase2-button" disabled={busy}><Plus size={16} /> Ajouter</button></form> : <p>Cette évaluation est publiée. Le contenu est en lecture seule; contacte l’administration pour toute modification.</p>}</section>}
    </>}
  </LearningPage>;
}
