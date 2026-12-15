import type { TeacherApplicationStatus } from '../../types/database';

export type TeacherJourney = {
  activeStep: 1 | 2 | 3 | 4;
  state: 'not_submitted' | 'reviewing' | 'changes_requested' | 'rejected' | 'approved';
  heading: string;
  description: string;
};

export function teacherApplicationJourney(status: TeacherApplicationStatus | null): TeacherJourney {
  if (status === 'approved') {
    return { activeStep: 4, state: 'approved', heading: 'Votre accès enseignant est activé.', description: 'Vous pouvez compléter votre profil et proposer des contenus. Leur publication reste soumise à la revue administrative.' };
  }
  if (status === 'changes_requested') {
    return { activeStep: 2, state: 'changes_requested', heading: 'Complétez votre dossier.', description: 'L’administration demande des informations complémentaires. Consultez son motif, mettez le dossier à jour puis soumettez-le à nouveau.' };
  }
  if (status === 'rejected') {
    return { activeStep: 2, state: 'rejected', heading: 'Consultez la décision et son motif.', description: 'Si la candidature peut être corrigée, mettez votre dossier à jour puis soumettez-le à nouveau.' };
  }
  if (status === 'pending' || status === 'in_review') {
    return { activeStep: 3, state: 'reviewing', heading: status === 'pending' ? 'Votre candidature a été transmise.' : 'Votre dossier est en cours d’examen.', description: 'Aucun accès enseignant n’est accordé pendant l’examen. Vous retrouverez la décision et son motif sur cette page.' };
  }
  return { activeStep: 2, state: 'not_submitted', heading: 'Prochaine étape : déposer votre candidature.', description: 'Votre compte de base reste inchangé. Le rôle enseignant ne sera activé qu’après approbation de l’administration.' };
}
