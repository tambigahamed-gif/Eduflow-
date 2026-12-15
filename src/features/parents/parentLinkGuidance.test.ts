import { describe, expect, it } from 'vitest';
import { parentLinkCodeErrorMessage, parentLinkRequestErrorMessage } from './parentLinkGuidance';

describe('messages de liaison parent (codes d’erreur RPC connus)', () => {
  it('explique un code inutilisable sans prétendre distinguer les causes', () => {
    expect(parentLinkRequestErrorMessage({ message: 'invalid_or_expired_code' })).toContain('invalide, expiré ou déjà utilisé');
  });

  it('redirige vers les demandes en attente si une demande existe déjà', () => {
    expect(parentLinkRequestErrorMessage({ message: 'request_already_pending' })).toContain('Demandes en attente');
  });

  it('explique la limite de génération et le prérequis du profil étudiant', () => {
    expect(parentLinkCodeErrorMessage({ message: 'please_wait_before_generating_another_code' })).toContain('une minute');
    expect(parentLinkCodeErrorMessage({ message: 'student_onboarding_required' })).toContain('profil élève');
  });

  it('utilise un message prudent pour une erreur inconnue', () => {
    expect(parentLinkRequestErrorMessage({ message: 'network failure' })).toBe('Erreur : la demande n’a pas abouti. Vérifiez le code et réessayez.');
  });
});
