import OpenAI from 'openai';

export const glm = new OpenAI({
  apiKey: process.env.GLM_API_KEY,
  baseURL: process.env.GLM_BASE_URL,
  timeout: 10000,
  maxRetries: 0,
});

export const GLM_MODEL = process.env.GLM_MODEL || 'glm-4-plus';
