type RpcError = { message?: string } | null | undefined;

export function parentLinkRequestErrorMessage(error: RpcError): string {
  const code = error?.message?.toLowerCase() ?? '';
  if (code.includes('request_already_pending')) {
    return 'Erreur : une demande est déjà en attente pour ce compte. Consultez la section « Demandes en attente » ci-dessous.';
  }
  if (code.includes('invalid_or_expired_code')) {
    return 'Erreur : ce code est invalide, expiré ou déjà utilisé. Demandez à l’élève de générer un nouveau code.';
  }
  if (code.includes('not_authenticated')) {
    return 'Erreur : votre session a expiré. Reconnectez-vous puis réessayez.';
  }
  return 'Erreur : la demande n’a pas abouti. Vérifiez le code et réessayez.';
}

export function parentLinkCodeErrorMessage(error: RpcError): string {
  const code = error?.message?.toLowerCase() ?? '';
  if (code.includes('please_wait_before_generating_another_code')) {
    return 'Erreur : impossible de générer un autre code aussi vite. Attendez une minute avant de réessayer.';
  }
  if (code.includes('student_onboarding_required')) {
    return 'Erreur : impossible de générer le code avant d’avoir terminé le profil élève.';
  }
  if (code.includes('not_authenticated')) {
    return 'Erreur : impossible de générer le code, votre session a expiré. Reconnectez-vous puis réessayez.';
  }
  return 'Erreur : le code n’a pas pu être généré. Vérifiez votre connexion et réessayez.';
}
