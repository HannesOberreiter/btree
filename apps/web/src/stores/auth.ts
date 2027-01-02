import type { AuthenticationResponseJSON } from '@simplewebauthn/browser';
import type { Company, User } from '@/types';
import { usePreferredLanguages, useStorage } from '@vueuse/core';
import dayjs from 'dayjs';
import { isEmpty } from 'lodash-es';
import { defineStore } from 'pinia';
import { i18n } from '@/boot/i18n';
import { useTrackEvent } from '@/composables/useTrackEvent';
import { Router } from '@/router';
import AuthService from '@/services/auth.service';

// The paid day itself is still valid.
function isPaidDayValid(date: dayjs.Dayjs) {
  return date.isValid() && !date.isBefore(dayjs(), 'day');
}

export const useAuthUserStore = defineStore('auth/user', {
  state: () => ({
    user: useStorage<User | Record<string, never>>('user', {}),
    company: useStorage<Company | Record<string, never>>('company', {}),
    activate: '',
    // Time of the last response that sent the session cookie again (login or
    // GET /v1/user/). The logout event reports the hours since then.
    sessionRenewedAt: useStorage<number>('session-renewed', 0)
  }),
  getters: {
    isLoggedIn: state => {
      return !isEmpty(state.user) && !isEmpty(state.company);
    },
    getLanguage: state => {
      const languages = usePreferredLanguages();
      const preferred = !isEmpty(state.user)
        ? state.user.lang
        : languages.value[0];
      let lang = preferred?.toLowerCase().split('-')[0];
      if (!lang) {
        lang = 'en';
      }
      if (!['de', 'fr', 'it'].includes(lang)) {
        lang = 'en';
      }
      return lang;
    },
    getUser: state => state.user,
    getCompany: state => state.company,
    getDateFormat: state => state.user.format,
    isReadOnly: state => state.company.rank === 3,
    isDemo: state => state.user.demo === true,
    isAdmin: state => state.company.rank === 1,
    isPremium: state => isPaidDayValid(dayjs(state.company.paid)),
    /*
     * Reads Company Object and returns helpful object
     */
    getPaidStatus: state => {
      const company = state.company;
      const result = {
        date: '---',
        name: 'Basic',
        icon: 'far fa-thumbs-down',
        status: false,
        rank: {
          name: 'Read-Only',
          id: 3
        }
      };
      const date = dayjs(company.paid);
      if (date.isValid()) {
        result.date = date.format('YYYY-MM-DD');
        if (isPaidDayValid(date)) {
          result.name = 'Premium';
          result.status = true;
          result.icon = 'far fa-thumbs-up';
        }
      }
      if (company.rank === 2) {
        result.rank.name = 'User';
        result.rank.id = 2;
      } else if (company.rank === 1) {
        result.rank.name = 'Admin';
        result.rank.id = 1;
      }
      return result;
    }
  },
  actions: {
    async checkLoginStatus() {
      const data = await AuthService.checkLogin();
      if (data) {
        this.refresh(data);
        this.markSessionRenewed();
        return true;
      }
      return false;
    },
    updateLang() {
      i18n.global.locale.value = (this.getLanguage ?? 'en') as any;
    },
    login(user: User) {
      return AuthService.login(user).then(
        async (res: any) => {
          this.refresh(res.data);
          this.markSessionRenewed();
          return Promise.resolve(user);
        },
        (error: any) => {
          console.error(error);
          this.user = {};
          this.company = {};
          return Promise.reject(error);
        }
      );
    },
    async passkeyLogin(
      challengeId: string,
      response: AuthenticationResponseJSON
    ) {
      try {
        const res = await AuthService.passkeyLogin(challengeId, response);
        this.refresh(res.data);
        this.markSessionRenewed();
        return res;
      } catch (error) {
        console.error(error);
        this.user = {};
        this.company = {};
        throw error;
      }
    },
    /**
     * Starts a demo session. A demo session cannot log in again, so the
     * store ends the current session first.
     */
    async demo(altcha: string) {
      await AuthService.logout();
      const lang = this.getLanguage === 'de' ? 'de' : 'en';
      const res = await AuthService.demo(lang, altcha).catch(error => {
        this.user = {};
        this.company = {};
        return Promise.reject(error);
      });
      this.refresh(res.data);
      this.markSessionRenewed();
    },
    async logout(
      reason: 'manual' | 'session-expired' | 'account-deleted' | 'demo-register'
    ) {
      // Send the event before the router hook resets the user ID. The value
      // is the hours since the session cookie was last sent, to check whether
      // a 'session-expired' logout follows a recent renewal.
      const renewedHours = this.sessionRenewedAt
        ? Math.round((Date.now() - this.sessionRenewedAt) / 360_000) / 10
        : undefined;
      useTrackEvent().track('Auth', 'logout', reason, renewedHours);
      await AuthService.logout();
      this.user = {};
      this.company = {};
      localStorage.removeItem('user');
      localStorage.removeItem('company');
      // A demo visitor who wants an account goes to the registration.
      if (reason === 'demo-register') {
        return await Router.push({ name: 'register' }).then(v => v);
      }
      return await Router.push({
        name: 'login',
        query: { next: Router.currentRoute.value.path }
      }).then(v => v);
    },
    markSessionRenewed() {
      this.sessionRenewedAt = Date.now();
    },
    refresh(data: any) {
      const curCompany = AuthService.getCurrentCompany(data);
      this.user = data;
      this.company = curCompany;
      this.updateLang();
    }
  }
});
