// Curated entry points connect visitor needs to possible work with Kaine.
import { isKaineScopeQuestion } from '../../worker/chat-policy.js';
import { visitorGuidance } from '../../worker/visitor-policy.js';

export const GEMINI_INITIAL_TOPICS = ['about', 'company', 'aurelodia', 'airlock', 'wikinb', 'routing'];

export const GEMINI_FOLLOWUPS = {
  about: ['company', 'aurelodia', 'workstyle'],
  workstyle: ['interview', 'loop', 'wikinb'],
  routing: ['workstyle', 'loop', 'wikinb'],
  interview: ['workstyle', 'about', 'loop'],
  learning: ['wikinb', 'workstyle', 'portfolio'],
  company: ['airlock', 'antibully', 'about'],
  airlock: ['platform', 'company', 'workstyle'],
  platform: ['airlock', 'loop', 'learning'],
  loop: ['workstyle', 'platform', 'wikinb'],
  antibully: ['company', 'workstyle', 'contact'],
  contact: ['company', 'portfolio', 'about'],
  aurelodia: ['music', 'wikinb', 'about'],
  music: ['aurelodia', 'portfolio', 'about'],
  wikinb: ['reader', 'learning', 'loop'],
  reader: ['wikinb', 'portfolio', 'learning'],
  portfolio: ['aurelodia', 'reader', 'contact'],
};

export const GEMINI_TOPICS = Object.keys(GEMINI_FOLLOWUPS);

// The local UI uses the existing Worker. Carry the visitor-facing response
// preference with the request, without changing its API or clipping user text.
export function withPlainLanguagePreference(message, preference, selectedQuestion = '') {
  // Leave free input untouched so it still reaches the Worker's scope filter.
  if (!selectedQuestion || message !== selectedQuestion) return message;
  const combined = `${message}\n\n${preference}`;
  return combined.length <= 1200 ? combined : message;
}

export function prepareVisitorRequest(message, preference, selectedQuestion, history = [], english = false) {
  // Classify original input before adding any mention of Kaine. Unrelated
  // requests must still reach the deployed Worker's existing scope filter.
  if (!isKaineScopeQuestion(message, history)) return message;
  const guidance = `${visitorGuidance(message, english)}\n${preference}`;
  return withPlainLanguagePreference(message, guidance, selectedQuestion === message ? selectedQuestion : message);
}
