import type {
  AuthDemoResponse,
  AuthEmailResponse,
  AuthLoginResponse,
  AuthLogoutResponse,
  AuthRegisterResponse,
  PasskeyAuthenticationOptions,
  PasskeySignUpOptions,
  PasskeySignUpResponse,
  AuthResetRequestResponse
} from '@/api/types';
import type {
  AuthenticationResponseJSON,
  RegistrationResponseJSON
} from '@simplewebauthn/browser';
import type { RegisterUser, User } from '@/types';
import { find } from 'lodash-es';
import { useApiFetch } from '@/composables/useApi';

class AuthService {
  async checkLogin() {
    const api = useApiFetch();

    return api
      .get('/v1/user/', '', true, false)
      .then(data => data)
      .catch(() => false);
  }

  login(user: User) {
    const api = useApiFetch();
    const data = JSON.stringify({
      email: user.email,
      password: user.password
    });
    return api.post('/v1/auth/login', data) as Promise<AuthLoginResponse>;
  }

  passkeyOptions() {
    const api = useApiFetch();
    return api.post(
      '/v1/auth/passkey/options',
      {}
    ) as Promise<PasskeyAuthenticationOptions>;
  }

  passkeySignUpOptions(user: RegisterUser) {
    const api = useApiFetch();
    const data = JSON.stringify({
      email: user.email,
      name: user.company,
      source: user.source,
      lang: user.lang,
      newsletter: !!user.newsletter
    });
    return api.post(
      '/v1/auth/passkey/register/options',
      data
    ) as Promise<PasskeySignUpOptions>;
  }

  passkeySignUp(challengeId: string, response: RegistrationResponseJSON) {
    const api = useApiFetch();
    return api.post('/v1/auth/passkey/register', {
      challengeId,
      response
    }) as Promise<PasskeySignUpResponse>;
  }

  passkeyLogin(challengeId: string, response: AuthenticationResponseJSON) {
    const api = useApiFetch();
    return api.post('/v1/auth/passkey/verify', {
      challengeId,
      response
    }) as Promise<AuthLoginResponse>;
  }

  /** Starts a read-only demo session. `altcha` is the captcha payload. */
  demo(lang: 'de' | 'en', altcha: string) {
    const api = useApiFetch();
    const data = JSON.stringify({ lang, altcha });
    return api.post('/v1/auth/demo', data) as Promise<AuthDemoResponse>;
  }

  async logout() {
    const api = useApiFetch();
    return (
      api.get('/v1/auth/logout', '', true, false) as Promise<AuthLogoutResponse>
    ).catch(() => false);
  }

  register(user: RegisterUser) {
    const api = useApiFetch();

    const data = JSON.stringify({
      name: user.company,
      email: user.email,
      password: user.password,
      source: user.source,
      lang: user.lang,
      format: user.format,
      newsletter: !!user.newsletter,
      isOAuth: !!user.isOAuth
    });
    return api.post('/v1/auth/register', data) as Promise<AuthRegisterResponse>;
  }

  resetMail(mail: any) {
    const api = useApiFetch();
    const data = JSON.stringify({
      email: mail.email
    });
    return api.post(
      '/v1/auth/reset',
      data
    ) as Promise<AuthResetRequestResponse>;
  }

  resetPassword(values: any) {
    const api = useApiFetch();
    const data = JSON.stringify({
      key: values.resetKey,
      password: values.password
    });
    return api.patch('/v1/auth/reset', data) as Promise<AuthEmailResponse>;
  }

  activate(value: any) {
    const api = useApiFetch();
    const data = JSON.stringify({
      confirm: value.resetKey
    });
    return api.patch('/v1/auth/confirm', data) as Promise<AuthEmailResponse>;
  }

  unsubscribe(mail: any) {
    const api = useApiFetch();
    const data = JSON.stringify({
      email: mail.email
    });
    return api.patch(
      '/v1/auth/unsubscribe',
      data
    ) as Promise<AuthEmailResponse>;
  }

  getCurrentCompany(user: User) {
    const curId = user.saved_company || 0;
    const companies = user.company;
    let currentCompany: any = companies[0];
    if (curId !== 0) {
      currentCompany = find(companies, { id: curId });
    }
    // In case the user got removed from the saved company
    if (!currentCompany) {
      currentCompany = companies[0];
    }
    localStorage.setItem('company', JSON.stringify(currentCompany));
    return currentCompany;
  }
}

export default new AuthService();
