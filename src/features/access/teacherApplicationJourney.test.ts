import { describe, expect, it } from 'vitest';
import { teacherApplicationJourney } from './teacherApplicationJourney';

describe('parcours de candidature enseignante', () => {
  it('oriente un compte sans dossier vers le dépôt de candidature', () => {
    const journey = teacherApplicationJourney(null);
    expect(journey.activeStep).toBe(2);
    expect(journey.heading).toContain('déposer votre candidature');
  });

  it('garde l’accès fermé pendant l’examen', () => {
    for (const status of ['pending', 'in_review'] as const) {
      const journey = teacherApplicationJourney(status);
      expect(journey.activeStep).toBe(3);
      expect(journey.description).toContain('Aucun accès enseignant');
    }
  });

  it('renvoie vers les compléments ou le motif après une décision négative', () => {
    expect(teacherApplicationJourney('changes_requested').state).toBe('changes_requested');
    expect(teacherApplicationJourney('rejected').state).toBe('rejected');
  });

  it('n’annonce l’accès activé qu’après approbation', () => {
    expect(teacherApplicationJourney('approved')).toMatchObject({ activeStep: 4, state: 'approved' });
  });
});
