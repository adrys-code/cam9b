type AuthLikeError = { code?: string; message?: string; status?: number } | null | undefined;

export function authErrorKey(error: AuthLikeError): string {
  switch (error?.code) {
    case 'invalid_credentials':
      return 'auth.errors.invalidCredentials';
    case 'email_not_confirmed':
      return 'auth.errors.emailNotConfirmed';
    case 'user_already_exists':
    case 'email_exists':
      return 'auth.errors.userExists';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'auth.errors.rateLimited';
    default:
      return 'common.error';
  }
}
