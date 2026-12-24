/** Korean preview; untranslated keys use explicit per-domain English fallback. */
import { creativeStatus } from './creative-status'

export const koreanTranslationStatus = {
  creative: creativeStatus,
  common: {
    translated: 120,
    englishFallback: 91,
  },
  layout: {
    translated: 62,
    englishFallback: 48,
  },
  'route-errors': {
    translated: 14,
    englishFallback: 0,
  },
  auth: {
    translated: 146,
    englishFallback: 3,
  },
  desktop: {
    translated: 6,
    englishFallback: 59,
  },
  home: {
    translated: 68,
    englishFallback: 93,
  },
  chat: {
    translated: 227,
    englishFallback: 114,
  },
  agent: {
    translated: 492,
    englishFallback: 330,
  },
  agents: {
    translated: 58,
    englishFallback: 97,
  },
  flow: {
    translated: 600,
    englishFallback: 794,
  },
  knowledge: {
    translated: 721,
    englishFallback: 771,
  },
  'document-create': {
    translated: 0,
    englishFallback: 25,
  },
  datasource: {
    translated: 27,
    englishFallback: 408,
  },
  explore: {
    translated: 10,
    englishFallback: 58,
  },
  search: {
    translated: 128,
    englishFallback: 115,
  },
  memory: {
    translated: 111,
    englishFallback: 866,
  },
  studio: {
    translated: 168,
    englishFallback: 1025,
  },
  mcp: {
    translated: 41,
    englishFallback: 167,
  },
  settings: {
    translated: 368,
    englishFallback: 1246,
  },
  sandbox: {
    translated: 79,
    englishFallback: 0,
  },
  channel: {
    translated: 9,
    englishFallback: 179,
  },
  skills: {
    translated: 308,
    englishFallback: 145,
  },
  appearance: {
    translated: 105,
    englishFallback: 1,
  },
  sources: {
    translated: 29,
    englishFallback: 0,
  },
  'preview-errors': {
    translated: 1,
    englishFallback: 9,
  },
  reference: {
    translated: 25,
    englishFallback: 0,
  },
  'ai-tools': {
    translated: 0,
    englishFallback: 99,
  },
  environment: {
    translated: 0,
    englishFallback: 140,
  },
} as const
