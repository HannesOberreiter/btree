export function passkeyErrorKey(error: unknown): string | null {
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
      return 'profile.passkeyInvalid';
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
      return 'profile.passkeyInvalid';
    }
  }

  return null;
}
