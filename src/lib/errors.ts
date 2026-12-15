export type ErrorKind = 'network' | 'auth' | 'validation' | 'conflict' | 'config' | 'unknown';

export class AppError extends Error {
  readonly kind: ErrorKind;
  readonly code?: string;
  readonly retryable: boolean;

  constructor(message: string, kind: ErrorKind = 'unknown', options?: { code?: string; retryable?: boolean }) {
    super(message);
    this.name = 'AppError';
    this.kind = kind;
    this.code = options?.code;
    this.retryable = options?.retryable ?? (kind === 'network');
  }
}

export function isNetworkError(err: unknown): boolean {
  if (err instanceof AppError) return err.kind === 'network';
  const msg = extractMessage(err).toLowerCase();
  return (
    msg.includes('network request failed') ||
    msg.includes('failed to fetch') ||
    msg.includes('fetch failed') ||
    msg.includes('networkerror') ||
    msg.includes('timeout') ||
    msg.includes('enotfound') ||
    msg.includes('econnrefused') ||
    msg.includes('offline')
  );
}

export function isSessionExpiredError(err: unknown): boolean {
  const code = extractCode(err).toLowerCase();
  const msg = extractMessage(err).toLowerCase();
  return (
    code === 'refresh_token_not_found' ||
    code === 'invalid_refresh_token' ||
    code === 'session_expired' ||
    msg.includes('jwt expired') ||
    msg.includes('invalid refresh token') ||
    msg.includes('refresh token not found') ||
    msg.includes('not authenticated')
  );
}

function extractMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'object' && err !== null && 'message' in err) {
    return String((err as { message: unknown }).message);
  }
  return String(err ?? 'Unknown error');
}

function extractCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err && (err as { code?: unknown }).code) {
    return String((err as { code: unknown }).code);
  }
  return '';
}

export function normalizeAuthError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  if (isNetworkError(err)) {
    return new AppError('NETWORK UNAVAILABLE. CHECK YOUR CONNECTION AND RETRY.', 'network', { retryable: true });
  }
  const code = extractCode(err).toLowerCase();
  const raw = extractMessage(err);
  const lower = raw.toLowerCase();

  if (code === 'invalid_credentials' || lower.includes('invalid login credentials')) {
    return new AppError('INVALID EMAIL OR PASSWORD.', 'auth', { code, retryable: false });
  }
  if (code === 'email_not_confirmed' || lower.includes('email not confirmed')) {
    return new AppError('EMAIL NOT VERIFIED. CHECK YOUR INBOX OR RESEND LINK.', 'auth', { code, retryable: false });
  }
  if (code === 'user_already_exists' || lower.includes('user already registered')) {
    return new AppError('AN ACCOUNT WITH THIS EMAIL ALREADY EXISTS.', 'auth', { code, retryable: false });
  }
  if (code === 'weak_password' || lower.includes('password should be at least')) {
    return new AppError('PASSWORD MUST BE AT LEAST 6 CHARACTERS.', 'validation', { code, retryable: false });
  }
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || lower.includes('rate limit')) {
    return new AppError('TOO MANY REQUESTS. WAIT A MOMENT AND TRY AGAIN.', 'auth', { code, retryable: true });
  }
  if (isSessionExpiredError(err)) {
    return new AppError('SESSION EXPIRED. PLEASE SIGN IN AGAIN.', 'auth', { code, retryable: false });
  }
  return new AppError(raw.toUpperCase(), 'auth', { code: code || undefined, retryable: false });
}

export function normalizeSupabaseError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  if (isNetworkError(err)) {
    return new AppError('OFFLINE — CHANGES QUEUED LOCALLY.', 'network', { retryable: true });
  }
  const code = extractCode(err);
  const raw = extractMessage(err);
  if (isSessionExpiredError(err)) {
    return new AppError('SESSION EXPIRED. PLEASE SIGN IN AGAIN.', 'auth', { code, retryable: false });
  }
  if (code === '23505') {
    return new AppError('RECORD ALREADY EXISTS.', 'conflict', { code, retryable: false });
  }
  if (code === '23503' || code === '23514' || code === '22P02') {
    return new AppError(raw.toUpperCase(), 'validation', { code, retryable: false });
  }
  return new AppError(raw.toUpperCase(), 'unknown', { code: code || undefined, retryable: false });
}
