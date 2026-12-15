import { ArrowRight, BookOpen, ClipboardCheck, FileText, FolderOpen, Video } from 'lucide-react';
import { Link } from 'react-router-dom';

const destinations = [
  { to: '/teacher/learning-contributions', title: 'Leçons, vidéos et ressources', description: 'Créer un brouillon pédagogique structuré, déposer une ressource ou soumettre une vidéo.', icon: FileText, tone: 'primary' },
  { to: '/teacher/legacy-contributions', title: 'Contributions antérieures', description: 'Retrouver les propositions créées dans l’ancien espace de contributions.', icon: FolderOpen, tone: 'secondary' },
  { to: '/teacher/courses', title: 'Cours proposés', description: 'Consulter les cours proposés dans le parcours historique.', icon: BookOpen, tone: 'secondary' },
  { to: '/teacher/resources', title: 'Ressources existantes', description: 'Consulter les ressources du parcours historique.', icon: Video, tone: 'secondary' },
] as const;

export function TeacherContentHubPage() {
  return <main className="phase2-page teacher-content-hub">
    <header className="phase2-heading"><span className="phase2-heading-icon" aria-hidden="true"><FolderOpen size={22}/></span><div><h1>Mes contenus</h1><p>Un seul point d’entrée pour retrouver vos propositions. Les anciens et nouveaux types de contenus restent dans leurs flux respectifs.</p></div></header>
    <div className="phase2-notice phase2-notice-info"><ClipboardCheck size={18}/><span><strong>Rappel :</strong> vos dépôts restent des brouillons ou des soumissions tant qu’un administrateur ne les a pas examinés. Seule l’administration peut approuver et publier.</span></div>
    <section className="teacher-content-grid" aria-label="Catégories de contenu">
      {destinations.map(({ to, title, description, icon: Icon, tone }) => <Link className={`teacher-content-card teacher-content-card-${tone}`} to={to} key={to}>
        <span className="teacher-content-card-icon"><Icon size={20}/></span><span className="teacher-content-card-copy"><strong>{title}</strong><small>{description}</small></span><ArrowRight className="teacher-content-card-arrow" size={18}/>
      </Link>)}
    </section>
    <section className="phase2-card teacher-content-assessment"><div><h2>Évaluations</h2><p>Les évaluations restent séparées des contenus de cours et nécessitent également une validation avant publication.</p></div><Link className="phase2-button phase2-button-secondary" to="/teacher/assessments">Ouvrir mes évaluations <ArrowRight size={16}/></Link></section>
  </main>;
}
