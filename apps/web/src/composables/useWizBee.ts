import { uid } from 'quasar';
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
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
  /** When the message was created, as a UNIX timestamp in milliseconds. */
  timestamp: number;
  toolName?: string;
  toolDone?: boolean;
  toolOutput?: string;
  toolInput?: string;
  /** Short summary to read aloud. Only for answers with voice output. */
  speech?: string;
  /** Topic of a complete answer, from the server. Only these get feedback. */
  topic?: string;
  rating?: Rating;
  /** The user sent this chat to b.tree. */
  isSent?: boolean;
}

export type Rating = 'up' | 'down';

/** A message as the user sends it to b.tree, without the data of the tools. */
export type FeedbackMessage = Pick<ChatMessage, 'role' | 'content'>;

// The limits of the server.
const MAX_FEEDBACK_MESSAGES = 50;
const MAX_FEEDBACK_CHARS = 10_000;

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

  function clearChat() {
    discardAnswer();
    chatHistory.value = [];
    error.value = undefined;
    question.value = '';
  }

  function upsertLastModelMessage(content: string) {
    const last = chatHistory.value.at(-1);
    if (last && last.role === 'model') {
      last.content = content;
    } else {
      chatHistory.value.push({ role: 'model', content, timestamp: Date.now() });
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

    discardAnswer();

    userQuestions.forEach(q =>
      chatHistory.value.push({ role: 'user', content: q, timestamp: Date.now() })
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
            aborted = true;
            break;
          }

          if (json.type === 'tool_call') {
            chatHistory.value.push({
              role: 'tool',
              content: json.toolName || 'tool',
              timestamp: Date.now(),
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

          if (json.type === 'done' && json.topic && !isStopRequested) {
            const answer = chatHistory.value.at(-1);
            if (answer?.role === 'model') {
              answer.topic = json.topic;
            }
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

  /** Count a thumbs up or down. This sends no text of the chat. */
  async function rateAnswer(message: ChatMessage, rating: Rating) {
    if (!message.topic || message.rating) {
      return;
    }
    message.rating = rating;
    try {
      await api.post('/v1/wizbee/feedback', { rating, topic: message.topic });
    } catch (e) {
      delete message.rating;
      throw e;
    }
  }

  /** The chat up to this answer, as the user can send it to b.tree. */
  function chatForFeedback(message: ChatMessage): FeedbackMessage[] {
    return chatHistory.value
      .slice(0, chatHistory.value.indexOf(message) + 1)
      .slice(-MAX_FEEDBACK_MESSAGES)
      .map(({ role, content }) => ({
        role,
        content: content.slice(0, MAX_FEEDBACK_CHARS)
      }));
  }

  function onConnectionError(e: unknown, controller: AbortController) {
    // The app closed this connection itself, this is not an error.
    if (abortController !== controller) {
      return;
    }
    console.error(e);
    closeStream();
    error.value = t('error.unknown');
    void fetchMonthlyUsage();
  }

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
    rateAnswer,
    chatForFeedback,
    abortStream,
    clearChat
  };
}
