/** Single source of truth for PostHog application metric names (posthog.metrics). */
export const METRIC = {
  /** counter: handled HTTP requests (attrs: method, route, status_class) */
  HTTP_REQUESTS: 'http.requests',
  /** histogram (ms): HTTP request duration (attrs: method, route, status_class) */
  HTTP_REQUEST_DURATION: 'http.request.duration',
  /** counter: scheduled job runs (attrs: job, outcome) */
  JOB_RUNS: 'job.runs',
  /** histogram (ms): scheduled job duration (attrs: job, outcome) */
  JOB_DURATION: 'job.duration',
  /** counter: outbound notifications attempted (attrs: channel, outcome) */
  NOTIFICATIONS_SENT: 'notifications.sent',
  /** counter: search credit purchases granted */
  SEARCH_CREDIT_PURCHASES: 'search_credits.purchases',
} as const;
