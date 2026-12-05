import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Bot, Send } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { supabase } from '../../lib/supabase';
import { LearningEmpty, LearningError, LearningLoading, LearningPage } from '../learning/LearningCommon';

type LessonOption = { id: string; title: string };
type ChatMessage = { role: 'student' | 'assistant'; text: string };
const messageOf = (error: unknown) => error instanceof Error ? error.message : 'EduAI n’a pas pu répondre. Réessaie plus tard.';

export function EduAIAssistantPage() {
  const { studentProfile } = useAuth();
  const [lessons, setLessons] = useState<LessonOption[]>([]);
  const [lessonId, setLessonId] = useState('');
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const systemId = studentProfile?.education_system_id ?? null;
  const classId = studentProfile?.class_id ?? null;
  const seriesId = studentProfile?.series_id ?? null;

  const loadLessons = useCallback(async () => {
    const client = supabase;
    if (!client || !systemId || !classId) { setLessons([]); setLoading(false); return; }
    setLoading(true); setError('');
    let courseQuery = client.from('learning_courses').select('id').eq('education_system_id', systemId)
      .eq('class_id', classId).eq('status', 'published');
    if (seriesId) courseQuery = courseQuery.or(`series_id.is.null,series_id.eq.${seriesId}`);
    const courseResult = await courseQuery.limit(100);
    if (courseResult.error) { setError(courseResult.error.message); setLoading(false); return; }
    const courseIds = (courseResult.data ?? []).map((row) => row.id);
    if (!courseIds.length) { setLessons([]); setLoading(false); return; }
    const lessonResult = await client.from('learning_lessons').select('id,title').in('course_id', courseIds).eq('status', 'published').order('title').limit(100);
    if (lessonResult.error) setError(lessonResult.error.message);
    const rows = lessonResult.data ?? [];
    setLessons(rows);
    setLessonId((current) => rows.some((row) => row.id === current) ? current : rows[0]?.id ?? '');
    setLoading(false);
  }, [classId, seriesId, systemId]);
  useEffect(() => {
    const timer = window.setTimeout(() => { void loadLessons(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadLessons]);

  const send = async (event: FormEvent) => {
    event.preventDefault();
    const text = question.trim(); const client = supabase;
    if (!client || !text || !lessonId || sending) return;
    if (text.length > 1200) { setError('La question doit rester sous 1 200 caractères.'); return; }
    setSending(true); setError(''); setMessages((current) => [...current, { role: 'student', text }]); setQuestion('');
    try {
      const { data, error: invokeError } = await client.functions.invoke('eduai-chat', { body: { lesson_id: lessonId, question: text } });
      if (invokeError) throw invokeError;
      const answer = data && typeof data === 'object' && 'answer' in data && typeof (data as { answer?: unknown }).answer === 'string' ? (data as { answer: string }).answer : '';
      if (!answer) throw new Error('Réponse EduAI vide ou indisponible. Vérifie que la fonction serveur est configurée.');
      setMessages((current) => [...current, { role: 'assistant', text: answer }]);
    } catch (cause) {
      setError(`${messageOf(cause)} L’assistant nécessite une fonction Edge déployée et configurée; aucune réponse n’est simulée.`);
    } finally { setSending(false); }
  };

  if (!studentProfile) return <LearningPage title="EduAI"><LearningEmpty title="Profil étudiant requis" description="Configure ton parcours pour accéder à un tuteur relié aux leçons publiées pour ta classe." /></LearningPage>;
  if (!supabase) return <LearningPage title="EduAI"><LearningError message="Supabase n’est pas configuré; l’assistant n’est pas simulé." /></LearningPage>;
  return <LearningPage title="EduAI · tuteur pédagogique" description="Pose une question sur une leçon publiée de ton parcours. L’assistant utilise uniquement le contenu pédagogique sélectionné.">
    <section className="learning-admin-section learning-ai-notice"><Bot size={22} /><div><strong>À utiliser pour comprendre, pas pour tricher.</strong><p>Les réponses peuvent contenir des erreurs. Ne partage ni nom complet, ni adresse, ni mot de passe, ni information personnelle. EduAI n’est pas disponible pendant une évaluation. Les échanges de cette page ne sont pas enregistrés dans ton historique.</p></div></section>
    {error && <LearningError message={error} />}
    {loading ? <LearningLoading label="Chargement des leçons accessibles…" /> : lessons.length === 0 ? <LearningEmpty title="Aucune leçon publiée disponible" description="EduAI s’appuie sur les leçons vérifiées. Une leçon publiée et accessible à ton parcours doit exister avant de commencer." /> : <>
      <label className="learning-ai-lesson">Leçon de référence<select value={lessonId} onChange={(event) => setLessonId(event.target.value)}>{lessons.map((lesson) => <option key={lesson.id} value={lesson.id}>{lesson.title}</option>)}</select></label>
      <section className="learning-ai-chat" aria-live="polite" aria-label="Conversation EduAI">
        {messages.length === 0 ? <p className="learning-ai-placeholder">Exemple : « Peux-tu m’expliquer cette notion avec un exemple simple ? »</p> : messages.map((message, index) => <article className={`learning-ai-message learning-ai-${message.role}`} key={`${index}-${message.role}`}><strong>{message.role === 'student' ? 'Toi' : 'EduAI'}</strong><p>{message.text}</p></article>)}
        {sending && <p role="status" className="learning-ai-placeholder">EduAI prépare une explication…</p>}
      </section>
      <form className="learning-form learning-ai-form" onSubmit={send}><label>Ta question<textarea required minLength={3} maxLength={1200} value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Décris ce que tu veux comprendre…" /></label><div className="learning-ai-form-footer"><small>{question.length}/1 200 caractères · aucune conversation n’est persistée ici</small><button className="phase2-button" disabled={sending || !lessonId || question.trim().length < 3}><Send size={16} />{sending ? 'Envoi…' : 'Poser la question'}</button></div></form>
    </>}
  </LearningPage>;
}
