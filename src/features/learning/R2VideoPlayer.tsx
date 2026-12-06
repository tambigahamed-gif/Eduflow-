import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { LearningError, LearningLoading } from './LearningCommon';

type Props = {
  videoId: string;
  title: string;
  poster: string | null;
  resumeAtSeconds: number;
  onProgress: (seconds: number) => void;
  onEnded: () => void;
};

export function R2VideoPlayer({ videoId, title, poster, resumeAtSeconds, onProgress, onEnded }: Props) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const element = useRef<HTMLVideoElement>(null);
  const lastSaved = useRef(-1);
  const resume = useRef(resumeAtSeconds);
  useEffect(() => { resume.current = resumeAtSeconds; }, [resumeAtSeconds]);

  const refreshUrl = useCallback(async () => {
    const client = supabase;
    if (!client) throw new Error('Supabase n’est pas configuré.');
    const { data, error: sessionError } = await client.auth.getSession();
    if (sessionError || !data.session?.access_token) throw new Error('Session élève indisponible.');
    const response = await fetch('/api/learning-media', {
      method: 'POST', headers: { authorization: `Bearer ${data.session.access_token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'read', videoId }),
    });
    const result = await response.json() as { url?: string; error?: string };
    if (!response.ok || !result.url) throw new Error(result.error || 'Lecture vidéo non autorisée.');
    setUrl(result.url);
  }, [videoId]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void refreshUrl().then(() => { if (active) setError(''); }).catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Impossible de préparer cette vidéo.'); });
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [refreshUrl, retry]);

  useEffect(() => {
    const media = element.current;
    if (!media || !url) return;
    const restore = () => {
      if (resume.current > 0 && Number.isFinite(media.duration) && resume.current < media.duration) {
        try { media.currentTime = resume.current; } catch { /* Some browsers reject a seek until metadata is stable. */ }
      }
    };
    media.addEventListener('loadedmetadata', restore, { once: true });
    return () => media.removeEventListener('loadedmetadata', restore);
  }, [url]);

  const progress = () => {
    const media = element.current;
    if (!media || !Number.isFinite(media.currentTime)) return;
    if (Math.abs(media.currentTime - lastSaved.current) < 5) return;
    lastSaved.current = media.currentTime;
    onProgress(media.currentTime);
  };

  if (error) return <div><LearningError message={error} /><button type="button" className="phase2-button" onClick={() => { setUrl(''); setRetry((value) => value + 1); }}>Réessayer l’accès</button></div>;
  if (!url) return <LearningLoading />;
  return <video ref={element} className="learning-video-player" controls playsInline preload="metadata" poster={poster ?? undefined} aria-label={title} src={url} onTimeUpdate={progress} onPause={progress} onEnded={() => { progress(); onEnded(); }} onError={() => { setError('La lecture a échoué. Vérifie ta connexion puis renouvelle l’accès temporaire.'); }} />;
}
