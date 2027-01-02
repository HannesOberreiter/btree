export function passkeyErrorKey(
  error: unknown,
  context: 'login' | 'registration' = 'login'
): string | null {
  const invalidPasskeyKey =
    context === 'registration'
      ? 'profile.passkeyRegistrationInvalid'
      : 'profile.passkeyInvalid';

  if (typeof error === 'object' && error !== null) {
    const apiError = error as {
      statusCode?: unknown;
      message?: unknown;
      name?: unknown;
    };
    if (apiError.statusCode === 403 && apiError.message === 'login_required') {
      return 'profile.passkeyLoginRequired';
    }
    if (apiError.statusCode === 403 && apiError.message === 'invalid passkey') {
      return invalidPasskeyKey;
    }

    if (apiError.name === 'NotAllowedError' || apiError.name === 'AbortError') {
      return 'profile.passkeyCancelled';
    }
    if (apiError.name === 'NotSupportedError') {
      return 'profile.passkeyNotSupported';
    }
    if (apiError.name === 'InvalidStateError') {
      return 'profile.passkeyAlreadyRegistered';
    }
    if (apiError.name === 'SecurityError') {
      return invalidPasskeyKey;
    }
  }

  return null;
}
