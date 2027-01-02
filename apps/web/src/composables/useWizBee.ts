import { uid } from 'quasar';
import { useEventListener } from '@vueuse/core';
import { computed, onScopeDispose, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { WizBeeChatListItem, WizBeeChatResponse } from '@/api/types';
import { useAuthUserStore } from '@/stores/auth';
import { useApiFetch } from '@/composables/useApi';

export interface MonthlyUsage {
  totalInputTokens: number;
  totalOutputTokens: number;
  totalRequests: number;
  estimatedCostEUR: number;
  monthlyLimitEUR: number;
  remainingBudgetEUR: number;
  isOverBudget: boolean;
}

export interface ChatMessage {
  role: 'user' | 'model' | 'tool';
  content: string;
  toolName?: string;
  toolDone?: boolean;
  toolOutput?: string;
  toolInput?: string;
  /** Short summary to read aloud. Only for answers with voice output. */
  speech?: string;
}

/** Open the last chat again when it is not older than this. */
const CONTINUE_HOURS = 12;
const POLL_MS = 2_000;

/** The server refused the question, so it is not in the saved chat. */
class RefusedError extends Error {
  constructor(readonly status: number) {
    super(`WizBee refused the question: ${status}`);
  }
}

interface UseWizBeeOptions {
  /** Ask for a spoken summary of each answer. */
  voice?: () => boolean;
  /** The spoken summary of an answer arrived. */
  onSpeech?: (message: ChatMessage) => void;
}

export function useWizBee(options: UseWizBeeOptions = {}) {
  const api = useApiFetch();
  const { t } = useI18n();
  const authStore = useAuthUserStore();

  const question = ref('');
  const chatHistory = ref<ChatMessage[]>([]);
  const error = ref<string | undefined>(undefined);
  const isFetching = ref(false);
  const isStreaming = ref(false);
  const monthlyUsage = ref<MonthlyUsage | null>(null);
  /** Stop was pressed, and the server completes its running step. */
  const isStopping = ref(false);
  /** Connection and request ID of the running answer. */
  let abortController: AbortController | null = null;
  let requestId: string | null = null;
  /** The user pressed Stop for the running answer, so do not read it aloud. */
  let isStopRequested = false;

  /** The chats of this account on all devices, newest first. */
  const savedChats = ref<WizBeeChatListItem[]>([]);
  /** ID of the open chat, null before its first question. */
  const chatId = ref<string | null>(null);
  /** Last activity of the open chat that this device knows. */
  let knownActivity = 0;
  let isDisposed = false;
  /** Changes when the user goes to another chat or asks a question. */
  let navigation = 0;

  const isPremium = computed(() => authStore.isPremium);
  const isDisabled = computed(
    () => !isPremium.value || (monthlyUsage.value?.isOverBudget ?? false)
  );
  // The budget is shown as a percentage: the EUR amounts include a safety
  // margin and do not match the real cost, a ratio is easier to understand.
  const usagePercent = computed(() => {
    const usage = monthlyUsage.value;
    if (!usage) {
      return 0;
    }
    // A zero limit means every request is over budget; avoid a misleading 0%.
    if (usage.monthlyLimitEUR <= 0) {
      return usage.isOverBudget ? 100 : 0;
    }
    const percent = Math.round(
      (usage.estimatedCostEUR / usage.monthlyLimitEUR) * 100
    );
    // Never show a full budget while questions are still accepted.
    return usage.isOverBudget ? percent : Math.min(percent, 99);
  });
  const remainingPercent = computed(() =>
    Math.max(0, 100 - usagePercent.value)
  );

  async function fetchMonthlyUsage() {
    try {
      const res = await api.get('/v1/wizbee/usage', {
        loadingIndicator: false
      });
      monthlyUsage.value = res;
    } catch {
      monthlyUsage.value = null;
    }
  }

  async function transcribeAudio(params: {
    blob: Blob;
    fileName: string;
    language?: string;
  }): Promise<{ text: string; language: string | null }> {
    const res = await api.postMultiPart('/v1/wizbee/transcribe', {
      audio: new File([params.blob], params.fileName, {
        type: params.blob.type || 'audio/webm'
      }),
      fileName: params.fileName,
      ...(params.language ? { language: params.language } : {})
    });
    return { text: res?.text ?? '', language: res?.language ?? null };
  }

  function loadSpeech(text: string, signal: AbortSignal): Promise<Blob> {
    return api.postForBlob(
      '/v1/wizbee/speech',
      { text, language: authStore.getLanguage ?? 'en' },
      signal
    );
  }

  /** Start a new chat. A running answer continues and is saved. */
  function clearChat() {
    navigation++;
    closeStream();
    chatId.value = null;
    chatHistory.value = [];
    error.value = undefined;
    question.value = '';
  }

  function upsertLastModelMessage(content: string) {
    const last = chatHistory.value.at(-1);
    if (last && last.role === 'model') {
      last.content = content;
    } else {
      chatHistory.value.push({ role: 'model', content });
    }
  }

  async function sendQuestion(input?: string) {
    const raw = input ?? question.value;
    error.value = undefined;

    const userQuestions = raw
      .split(/\n+/)
      .map(q => q.trim())
      .filter(q => q.length > 0);
    if (userQuestions.length === 0) {
      return;
    }

    navigation++;
    discardAnswer();
    chatId.value ??= uid();

    userQuestions.forEach(q =>
      chatHistory.value.push({ role: 'user', content: q })
    );
    question.value = '';

    isFetching.value = true;
    const controller = new AbortController();
    abortController = controller;
    requestId = uid();
    isStopRequested = false;

    const body = {
      question: userQuestions.join('\n'),
      requestId,
      chatId: chatId.value,
      history: chatHistory.value.slice(0, -userQuestions.length),
      ...(options.voice?.() ? { voice: authStore.getLanguage } : {})
    };

    try {
      const response = await api.stream(
        '/v1/wizbee/ask/stream',
        body,
        controller.signal
      );
      if (abortController !== controller) {
        return;
      }
      if (!response.ok) {
        throw new RefusedError(response.status);
      }
      const responseStream = response.body!;
      isStreaming.value = true;
      isFetching.value = false;
      const reader = responseStream.getReader();

      let accumulated = '';
      let modelText = '';

      const reading = reader.read().then(function processStream({
        done,
        value
      }): any {
        // Another answer runs already, or the chat is empty again.
        if (abortController !== controller) {
          return;
        }
        if (done) {
          closeStream();
          if (modelText) {
            upsertLastModelMessage(modelText);
          }
          void fetchMonthlyUsage();
          void loadChats();
          return;
        }

        const decoded = new TextDecoder('utf-8').decode(value);
        accumulated += decoded;
        const responses = accumulated.split(/\}\s*\{/);
        let newAccum = '';
        let aborted = false;

        for (let i = 0; i < responses.length; i++) {
          let response = responses[i];
          if (i !== 0) {
            response = `{${response}`;
          }
          if (i !== responses.length - 1) {
            response = `${response}}`;
          }
          if (!response) {
            continue;
          }

          let json: any;
          try {
            json = JSON.parse(response);
          } catch {
            newAccum = response;
            continue;
          }

          if (json.type === 'error') {
            error.value = json.content || t('error.unknown');
            // Leave any tool rows that were in-progress visibly "done" so the
            // UI doesn't keep a spinner forever, and fully reset streaming
            // state — the server may still send a `done` frame, but we treat
            // the request as terminated from the client's point of view.
            closeStream();
            void fetchMonthlyUsage();
            void loadChats();
            aborted = true;
            break;
          }

          if (json.type === 'tool_call') {
            chatHistory.value.push({
              role: 'tool',
              content: json.toolName || 'tool',
              toolName: json.toolName,
              toolInput: JSON.stringify(json.toolInput),
              toolDone: false
            });
          }

          if (json.type === 'tool_result') {
            const toolMsg = [...chatHistory.value]
              .reverse()
              .find(
                m =>
                  m.role === 'tool' &&
                  m.toolName === json.toolName &&
                  !m.toolDone
              );
            if (toolMsg) {
              toolMsg.toolDone = true;
              toolMsg.toolOutput = JSON.stringify(json.toolOutput);
            }
            // Reset modelText so the next text chunk starts a new model bubble
            modelText = '';
          }

          if (json.type === 'text') {
            modelText += json.content;
            upsertLastModelMessage(modelText);
          }

          if (json.type === 'speech') {
            const answer = chatHistory.value.at(-1);
            if (answer?.role === 'model') {
              answer.speech = json.content;
              if (!isStopRequested) {
                options.onSpeech?.(answer);
              }
            }
          }
        }

        accumulated = newAccum;
        if (aborted) {
          return;
        }
        return reader.read().then(processStream);
      });
      reading.catch(e => onConnectionError(e, controller));
    } catch (e) {
      onConnectionError(e, controller);
    }
  }

  function onConnectionError(e: unknown, controller: AbortController) {
    // The app closed this connection itself, this is not an error.
    if (abortController !== controller) {
      return;
    }
    console.error(e);
    closeStream();
    error.value = errorText(e);
    void fetchMonthlyUsage();
    if (!(e instanceof RefusedError)) {
      void recoverChat();
    }
  }

  function errorText(e: unknown): string {
    if (e instanceof RefusedError && e.status === 402) {
      return t('error.premium');
    }
    if (e instanceof RefusedError && e.status === 429) {
      return t('error.tokenLimit');
    }
    return t('error.unknown');
  }

  /** The server completes an answer also when the connection is lost. */
  async function recoverChat() {
    const id = chatId.value;
    const lastQuestion = chatHistory.value.findLast(m => m.role === 'user');
    if (!id || !lastQuestion) {
      return;
    }
    try {
      const chat = await fetchChat(id);
      const saved = chat.messages.findLast(m => m.role === 'user');
      // The question did not reach the server when it is not in the chat. A
      // question with several lines is one message there.
      if (
        chatId.value === id &&
        !requestId &&
        saved?.content.endsWith(lastQuestion.content)
      ) {
        showChat(chat);
      }
    } catch (e) {
      console.warn('WizBee chat', e);
    }
  }

  async function fetchChat(id: string): Promise<WizBeeChatResponse> {
    const chat = await api.get(`/v1/wizbee/chats/${id}`, '', false);
    if (!Array.isArray(chat?.messages)) {
      throw new TypeError('Invalid chat');
    }
    return chat;
  }

  function showChat(chat: WizBeeChatResponse) {
    closeStream();
    error.value = undefined;
    chatId.value = chat.id;
    chatHistory.value = chat.messages;
    knownActivity = chat.lastActivity;
    if (chat.runningRequestId) {
      requestId = chat.runningRequestId;
      isFetching.value = true;
      pollAnswer(chat.id, chat.runningRequestId);
    }
  }

  /** Wait for an answer that runs without a connection to this component. */
  function pollAnswer(id: string, runningId: string) {
    setTimeout(async () => {
      const isOpen = () =>
        !isDisposed && chatId.value === id && requestId === runningId;
      if (!isOpen()) {
        return;
      }
      try {
        const chat = await fetchChat(id);
        if (!isOpen()) {
          return;
        }
        if (chat.runningRequestId !== runningId) {
          showChat(chat);
          void fetchMonthlyUsage();
          void loadChats();
          return;
        }
      } catch (e: any) {
        // Without a status code there is no connection, so try again.
        if (isOpen() && e?.statusCode) {
          closeStream();
          error.value = t('error.unknown');
          return;
        }
      }
      pollAnswer(id, runningId);
    }, POLL_MS);
  }

  async function loadChats() {
    try {
      const chats = await api.get('/v1/wizbee/chats', '', false);
      savedChats.value = Array.isArray(chats) ? chats : [];
      const open = savedChats.value.find(chat => chat.id === chatId.value);
      if (open && !requestId) {
        knownActivity = Math.max(knownActivity, open.lastActivity);
      }
    } catch (e) {
      // The chat also works without the list.
      console.warn('WizBee chats', e);
    }
  }

  async function openChat(id: string) {
    const current = ++navigation;
    const chat = await fetchChat(id);
    if (navigation === current && !isDisposed) {
      showChat(chat);
    }
  }

  /** Continue the last chat, also from another device. */
  async function continueLastChat() {
    await loadChats();
    const last = savedChats.value[0];
    const oldest = Date.now() / 1000 - CONTINUE_HOURS * 3600;
    const isUntouched = () =>
      !chatId.value && chatHistory.value.length === 0 && !question.value;
    if (!last || last.lastActivity < oldest || !isUntouched()) {
      return;
    }
    try {
      const chat = await fetchChat(last.id);
      if (isUntouched() && !isDisposed) {
        showChat(chat);
      }
    } catch (e) {
      console.warn('WizBee chat', e);
    }
  }

  async function deleteChat(id: string) {
    if (chatId.value === id) {
      discardAnswer();
    }
    await api.remove(`/v1/wizbee/chats/${id}`);
    savedChats.value = savedChats.value.filter(chat => chat.id !== id);
    if (chatId.value === id) {
      clearChat();
    }
  }

  /** Show what another device added, when the user comes back to this one. */
  async function refreshChat() {
    const id = chatId.value;
    const known = knownActivity;
    if (document.visibilityState !== 'visible' || requestId) {
      return;
    }
    await loadChats();
    const open = savedChats.value.find(chat => chat.id === id);
    if (!id || !open || open.lastActivity <= known) {
      return;
    }
    try {
      const chat = await fetchChat(id);
      if (chatId.value === id && !requestId && !isDisposed) {
        showChat(chat);
      }
    } catch (e) {
      console.warn('WizBee chat', e);
    }
  }

  useEventListener(document, 'visibilitychange', () => void refreshChat());
  onScopeDispose(() => {
    isDisposed = true;
  });

  /** End the answer in the app. This does not stop the work on the server. */
  function closeStream() {
    const controller = abortController;
    abortController = null;
    requestId = null;
    controller?.abort();
    isFetching.value = false;
    isStreaming.value = false;
    isStopping.value = false;
    // No spinner forever. Without a toolOutput, the server tells WizBee that
    // the result is unknown.
    chatHistory.value
      .filter(m => m.role === 'tool' && !m.toolDone)
      .forEach(m => {
        m.toolDone = true;
      });
  }

  async function cancelOnServer(id: string): Promise<boolean> {
    const res = await api.post('/v1/wizbee/ask/cancel', { requestId: id });
    return res?.cancelled === true;
  }

  /** Stop the running answer and do not wait for its last step. */
  function discardAnswer() {
    if (requestId) {
      cancelOnServer(requestId).catch(e => console.error(e));
    }
    closeStream();
  }

  /**
   * Stop the running answer. The connection stays open until the server ends
   * it, so that the result of a tool that already runs is still shown.
   */
  async function abortStream() {
    const id = requestId;
    if (!id || isStopping.value) {
      return;
    }
    isStopping.value = true;
    isStopRequested = true;
    try {
      const cancelled = await cancelOnServer(id);
      // Not running: the end of the answer is already on its way.
      if (!cancelled && requestId === id) {
        isStopping.value = false;
      }
    } catch (e) {
      console.error(e);
      if (requestId === id) {
        isStopping.value = false;
        error.value = t('error.wizbeeStop');
      }
    }
  }

  return {
    question,
    chatHistory,
    error,
    isFetching,
    isStreaming,
    isStopping,
    monthlyUsage,
    isPremium,
    isDisabled,
    usagePercent,
    remainingPercent,
    fetchMonthlyUsage,
    transcribeAudio,
    loadSpeech,
    sendQuestion,
    abortStream,
    clearChat,
    savedChats,
    chatId,
    continueLastChat,
    openChat,
    deleteChat
  };
}
