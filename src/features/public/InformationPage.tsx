import { ArrowRight, ChevronRight, CircleHelp, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

type InfoPage = 'about' | 'features' | 'pricing' | 'faq' | 'contact' | 'privacy' | 'terms';

const pageMeta: Record<InfoPage, { eyebrow: string; title: string; intro: string }> = {
  about: { eyebrow: 'NOTRE VISION', title: 'Une meilleure façon d’apprendre commence par comprendre.', intro: 'eduschole se construit comme un environnement d’apprentissage complet, accessible et rassurant, où l’élève progresse à son rythme.' },
  features: { eyebrow: 'LA PLATEFORME', title: 'Des outils pour apprendre avec intention.', intro: 'Le code comprend plusieurs espaces et outils pédagogiques. Ils ne sont pas disponibles en SaaS tant que Supabase et les permissions n’ont pas été configurés et vérifiés.' },
  pricing: { eyebrow: 'OFFRES ENVISAGÉES', title: 'Des tarifs simples, pensés pour rester accessibles.', intro: 'Les prix ci-dessous sont des propositions du cahier des charges, pas une offre commerciale activée. Aucun paiement n’est disponible dans cette phase.' },
  faq: { eyebrow: 'QUESTIONS FRÉQUENTES', title: 'Les réponses, sans détour.', intro: 'Voici ce que le code prévoit et ce qui doit encore être validé avant une ouverture aux utilisateurs.' },
  contact: { eyebrow: 'NOUS JOINDRE', title: 'eduschole se construit avec attention.', intro: 'Le canal de support client n’est pas encore configuré. Nous n’affichons pas d’adresse de contact qui n’a pas été validée.' },
  privacy: { eyebrow: 'VIE PRIVÉE', title: 'Tes informations méritent une attention particulière.', intro: 'Document de pré-lancement — cette notice doit être complétée et vérifiée avant toute ouverture publique aux élèves.' },
  terms: { eyebrow: 'CONDITIONS', title: 'Des règles claires pour un espace de confiance.', intro: 'Document de pré-lancement — ces conditions doivent faire l’objet d’une revue juridique et d’une validation avant lancement public.' },
};

const faq = [
  { question: 'eduschole est-il déjà ouvert aux élèves ?', answer: 'Pas dans l’environnement vérifié. Le code contient l’inscription, le catalogue, les leçons et plusieurs espaces de rôle, mais leur disponibilité dépend de Supabase, des migrations et de tests Auth/RLS/Storage réels.' },
  { question: 'Quels contenus sont disponibles ?', answer: 'Le catalogue ne montre que les cours, leçons, ressources et vidéos réellement publiés pour le parcours d’un élève. Aucun contenu pédagogique ni aucune progression de démonstration ne sont ajoutés automatiquement.' },
  { question: 'Comment choisir mon niveau et ma classe ?', answer: 'Lorsque Supabase est configuré et que le référentiel est chargé, l’onboarding permet de choisir le système éducatif, le niveau, la classe et, lorsque c’est applicable, une série. Ces choix ne certifient pas un programme officiel.' },
  { question: 'L’assistant EduAI ou les examens sont-ils actifs ?', answer: 'Non. EduAI, les examens complets, la correction automatique, les scores et les abonnements ne sont pas implémentés. Les exercices éventuels dans une leçon sont du contenu éditorial, sans tentative ni note.' },
  { question: 'Puis-je suivre les progrès de mon enfant ?', answer: 'Le code prévoit un espace parent, une demande de liaison confirmée par l’élève et l’accès à certains événements réels. Ces fonctions nécessitent une base active et des tests d’accès entre comptes; la liaison n’est pas une vérification juridique de tutelle.' },
  { question: 'Les enseignants peuvent-ils publier leurs contenus ?', answer: 'Le code permet aux enseignants autorisés de déposer des propositions gratuites. Seule l’administration peut les examiner, les approuver puis publier le contenu canonique.' },
  { question: 'Les abonnements Premium et paiements fonctionnent-ils ?', answer: 'Non. Les montants mensuel et annuel figurant dans le cahier des charges restent indicatifs. Aucun abonnement ni moyen de paiement n’est activé.' },
  { question: 'Puis-je me connecter avec Google ?', answer: 'Seulement si le propriétaire configure le fournisseur Google dans Supabase Auth, renseigne les URL autorisées et active l’option prévue; le bouton reste caché par défaut.' },
];

const futureFeatures = [
  { label: 'Site et comptes', state: 'Code livré · service à valider', description: 'Site responsive, inscription, profil étudiant et onboarding; Auth nécessite un projet Supabase actif et configuré.' },
  { label: 'Système pédagogique', state: 'Code livré · intégration à valider', description: 'Référentiels, catalogue, cours, leçons, ressources privées, vidéos externes, favoris et reprise de lecture; aucun contenu n’est simulé.' },
  { label: 'Espaces de rôle', state: 'Code livré · permissions à tester', description: 'Espaces parent, enseignant et administration, avec revue de contenu côté admin; validation réelle des rôles/RLS/Storage encore requise.' },
];

function DocumentWarning() {
  return <div className="document-warning"><ShieldCheck size={18} /><p><strong>À valider avant le lancement public.</strong> Ce document décrit l’intention de confidentialité eduschole; il ne remplace pas une politique finalisée, une analyse des obligations applicables ni l’avis d’un professionnel.</p></div>;
}

export function InformationPage({ page }: { page: InfoPage }) {
  const meta = pageMeta[page];
  return (
    <div className="info-page page-wrap">
      <header className="info-hero"><span className="eyebrow">{meta.eyebrow}</span><h1>{meta.title}</h1><p>{meta.intro}</p></header>

      {page === 'about' && <section className="info-section about-grid">
        <article><span className="eyebrow">POURQUOI EDUSCHOLE</span><h2>Apprendre, ce n’est pas seulement consulter.</h2><p>Un apprentissage durable demande des explications accessibles, de la pratique et des repères pour progresser. eduschole réunit ces besoins dans une vision cohérente.</p></article>
        <article className="info-highlight"><span className="info-highlight-icon"><CircleHelp size={22} /></span><h3>Comprendre d’abord.</h3><p>Des parcours pensés autour de la compréhension, de la confiance et de l’autonomie.</p></article>
        <article className="info-highlight info-highlight-blue"><span className="info-highlight-icon"><ShieldCheck size={22} /></span><h3>Protéger le parcours.</h3><p>Les rôles, l’accès aux données et la place des familles sont conçus avec prudence.</p></article>
        <article><span className="eyebrow">UNE MARQUE OUVERTE</span><h2>Un projet international, ancré dans le réel.</h2><p>Le lancement est prévu au Burkina Faso, avec une structure technique destinée à accueillir d’autres systèmes éducatifs francophones. Aucun contenu n’est présenté comme officiel sans source vérifiée.</p></article>
      </section>}

      {page === 'features' && <section className="info-section roadmap-list">
        {futureFeatures.map((feature, index) => <article className="roadmap-row" key={feature.label}><span className="roadmap-index">0{index + 1}</span><div><span className="roadmap-state">{feature.state}</span><h2>{feature.label}</h2><p>{feature.description}</p></div><ChevronRight size={20} /></article>)}
        <p className="notice-inline">Code livré ne signifie pas service activé : aucune disponibilité publique ne doit être annoncée avant la configuration du backend et la validation des permissions. Une fonction non disponible n’est ni simulée ni présentée comme active.</p>
      </section>}

      {page === 'pricing' && <section className="info-section pricing-grid">
        <article className="pricing-card"><span className="pricing-plan">FREE</span><h2>0 <small>FCFA</small></h2><p className="pricing-description">L’accès essentiel, envisagé comme gratuit.</p><ul><li>Inscription gratuite (après activation)</li><li>Contenus publiés selon le parcours (service à activer)</li><li>EduAI non disponible</li><li>Progression de lecture (après validation backend)</li></ul><Link className="button button-outline button-wide" to="/register">Préparer mon espace <ArrowRight size={16} /></Link><small className="pricing-status">Offre indicative; Auth dépend de la configuration Supabase.</small></article>
        <article className="pricing-card pricing-card-premium"><span className="pricing-badge">Proposition · non activée</span><span className="pricing-plan">PREMIUM MENSUEL</span><h2>1 500 <small>FCFA / mois</small></h2><p className="pricing-description">Prix indicatif fourni dans le cahier des charges; offre non commercialisée.</p><ul><li>Accès EduAI élargi (prévu)</li><li>Ressources et vidéos Premium (prévues)</li><li>Examens blancs supplémentaires (prévus)</li><li>Suivi détaillé (prévu)</li></ul><button className="button button-disabled button-wide" type="button" disabled>Non disponible</button><small className="pricing-status">Aucun paiement ni abonnement n’est activé.</small></article>
        <article className="pricing-card"><span className="pricing-plan">PREMIUM ANNUEL</span><h2>15 000 <small>FCFA / an</small></h2><p className="pricing-description">Proposition annuelle indicative, configurable ultérieurement.</p><ul><li>Tarifs à confirmer par l’administration</li><li>Suivi parental essentiel prévu gratuit</li><li>Contribution enseignante prévue gratuite au lancement</li></ul><button className="button button-disabled button-wide" type="button" disabled>Non disponible</button><small className="pricing-status">Prix à valider avant toute mise en vente.</small></article>
      </section>}

      {page === 'faq' && <section className="info-section faq-list">
        {faq.map((item) => <details key={item.question} className="faq-item"><summary>{item.question}<ChevronRight size={18} /></summary><p>{item.answer}</p></details>)}
      </section>}

      {page === 'contact' && <section className="info-section contact-card"><span className="contact-icon"><CircleHelp size={22} /></span><h2>Le canal de contact sera annoncé ici.</h2><p>Le produit est actuellement en développement. Aucun formulaire ne transmet de message et aucun email de support n’a encore été publié. Pour une question sur un compte de test, contacte l’équipe qui t’a invité à tester eduschole.</p><Link to="/faq" className="text-link">Consulter les réponses fréquentes <ArrowRight size={16} /></Link></section>}

      {page === 'privacy' && <section className="info-section legal-document"><DocumentWarning /><h2>Données susceptibles d’être traitées</h2><p>Le code prévoit l’adresse email, le prénom, le nom, le rôle, le profil scolaire (système, niveau, classe, série), les favoris et l’historique/progression de lecture. Il prévoit également des demandes de liaison parent-enfant, des préférences/notifications et des contributions pédagogiques d’enseignants. Les catégories réellement collectées dépendront des fonctions activées et des données fournies. Dans l’environnement vérifié pour cette livraison, le projet Supabase eduschole est inactif; l’authentification et les espaces protégés n’ont donc pas été testés.</p><h2>Accès et sécurité prévus</h2><p>Le code fournit des règles RLS et des politiques Storage à contrôler sur une instance active avant toute collecte réelle. Les espaces parent, enseignant et administration sont implémentés dans l’application, mais leur présence dans le code ne prouve pas que les permissions du service distant sont correctement déployées.</p><h2>À compléter par le propriétaire avant lancement</h2><ul><li>Identité juridique de l’éditeur et coordonnées vérifiées.</li><li>Base légale et consentement adapté aux mineurs et à leurs représentants.</li><li>Région d’hébergement Supabase, sous-traitants, durée de conservation et procédure de suppression/export.</li><li>Adresse de contact pour les demandes d’accès, correction et suppression.</li><li>Revue des obligations applicables dans chaque pays d’exploitation.</li></ul><p>Cette page est un brouillon informatif, pas une garantie de conformité. Ne recueille pas de données réelles d’élèves avant la revue juridique, l’activation contrôlée du backend et les tests de sécurité.</p></section>}

      {page === 'terms' && <section className="info-section legal-document"><DocumentWarning /><h2>État du service</h2><p>Le dépôt contient les interfaces et le code de plusieurs espaces ainsi qu’un système pédagogique. Leur activation pour des utilisateurs réels reste conditionnée à un backend Supabase configuré, à l’application vérifiée des migrations et aux tests des droits d’accès. Les examens complets, EduAI et les paiements ne sont pas implémentés.</p><h2>Compte et usage</h2><p>Après configuration et lancement autorisé, les utilisateurs devront fournir des informations exactes, préserver leurs moyens d’accès et respecter les droits d’auteur et les autres utilisateurs. L’inscription publique crée un compte étudiant; elle ne confère aucun rôle administratif.</p><h2>Contenus et résultats</h2><p>Les cours et contenus du catalogue doivent être réellement publiés et associés au parcours concerné; aucun programme officiel n’est revendiqué sans validation. Les exercices présents dans une leçon sont éditoriaux et ne génèrent ni tentative ni résultat.</p><h2>À valider avant ouverture</h2><p>Les règles d’âge, de consentement parental, de modération, de propriété intellectuelle, de responsabilité, de résiliation, de droit applicable et de règlement des litiges doivent être complétées par le propriétaire et examinées avant tout lancement public.</p></section>}

      {['about', 'features', 'faq'].includes(page) && <section className="info-bottom-cta"><span className="eyebrow">LE PROCHAIN PAS</span><h2>Prépare ton espace eduschole.</h2><p>Les nouvelles fonctionnalités seront mises en service progressivement.</p><Link className="button button-primary" to="/register">Créer un compte étudiant <ArrowRight size={16} /></Link></section>}
    </div>
  );
}
