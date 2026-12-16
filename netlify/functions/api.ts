/**
 * Netlify Functions entrypoint wrapping AlgoChat's Express REST API via `serverless-http`.
 * Normalizes both `/api/*` rewrite paths and direct `/.netlify/functions/api/*` paths,
 * preserves `Set-Cookie` headers, and enables binary encoding for attachment downloads.
 */
import type { Handler, HandlerContext, HandlerEvent, HandlerResponse } from '@netlify/functions';
import serverless from 'serverless-http';
import { createApiApp, noopRealtimeBridge } from '../../src/server/createApp.ts';

const FUNCTION_PREFIX = '/.netlify/functions/api';

const app = createApiApp(noopRealtimeBridge);

const serverlessHandler = serverless(app, {
  binary: [
    'image/*',
    'application/pdf',
    'application/zip',
    'application/octet-stream',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'audio/*',
    'video/*',
  ],
});

function normalizePath(rawPath: string | undefined): string {
  const path = rawPath || '/api';
  if (path.startsWith(FUNCTION_PREFIX)) {
    const rest = path.slice(FUNCTION_PREFIX.length);
    if (!rest || rest === '/') return '/api';
    if (rest.startsWith('/api/') || rest === '/api') return rest;
    return `/api${rest.startsWith('/') ? rest : `/${rest}`}`;
  }
  return path;
}

export const handler: Handler = async (
  event: HandlerEvent,
  context: HandlerContext,
): Promise<HandlerResponse> => {
  const normalizedEvent: HandlerEvent = {
    ...event,
    path: normalizePath(event.path),
  };
  const result = await serverlessHandler(normalizedEvent, context);
  return result as HandlerResponse;
};
