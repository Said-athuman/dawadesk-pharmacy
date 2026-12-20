export class GmailAuthError extends Error {
  constructor(message = 'Your Gmail session expired. Please sign in again.') {
    super(message);
    this.name = 'GmailAuthError';
  }
}

export interface GmailHeader {
  name: string;
  value: string;
}

export interface GmailMessagePart {
  mimeType?: string;
  body?: { data?: string; size?: number };
  parts?: GmailMessagePart[];
}

export interface GmailRawMessage {
  id: string;
  threadId: string;
  labelIds?: string[];
  snippet?: string;
  internalDate?: string;
  payload?: {
    headers?: GmailHeader[];
    mimeType?: string;
    body?: { data?: string; size?: number };
    parts?: GmailMessagePart[];
  };
}

export interface GmailMessageSummary {
  id: string;
  threadId: string;
  labelIds: string[];
  unread: boolean;
  subject: string;
  from: string;
  to: string;
  date: string;
  snippet: string;
  bodyText: string;
}

export type GmailFolder = 'INBOX' | 'SENT' | 'DRAFT' | 'TRASH';

const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';

function getHeader(headers: GmailHeader[] | undefined, name: string): string {
  if (!headers) return '';
  const found = headers.find((h) => h.name.toLowerCase() === name.toLowerCase());
  return found?.value ?? '';
}

function decodeBase64Url(input: string): string {
  try {
    const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
    const binary = window.atob(padded);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return '';
  }
}

function encodeBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window
    .btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function stripHtmlTags(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return (doc.body.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim();
}

function extractBodyText(payload: GmailRawMessage['payload']): string {
  if (!payload) return '';
  const findPart = (
    parts: GmailMessagePart[] | undefined,
    mime: string
  ): string | null => {
    if (!parts) return null;
    for (const part of parts) {
      if (part.mimeType === mime && part.body?.data) {
        return decodeBase64Url(part.body.data);
      }
      if (part.parts) {
        const nested = findPart(part.parts, mime);
        if (nested) return nested;
      }
    }
    return null;
  };

  if (payload.mimeType === 'text/plain' && payload.body?.data) {
    return decodeBase64Url(payload.body.data);
  }

  const plain = findPart(payload.parts, 'text/plain');
  if (plain) return plain;

  const html =
    findPart(payload.parts, 'text/html') ??
    (payload.mimeType === 'text/html' && payload.body?.data
      ? decodeBase64Url(payload.body.data)
      : null);

  if (html) return stripHtmlTags(html);
  return '';
}

function toSummary(raw: GmailRawMessage): GmailMessageSummary {
  const headers = raw.payload?.headers;
  const labelIds = raw.labelIds ?? [];
  const internalMs = raw.internalDate ? Number(raw.internalDate) : NaN;
  const headerDate = getHeader(headers, 'Date');
  const displayDate = Number.isFinite(internalMs)
    ? new Date(internalMs).toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : headerDate;

  return {
    id: raw.id,
    threadId: raw.threadId,
    labelIds,
    unread: labelIds.includes('UNREAD'),
    subject: getHeader(headers, 'Subject') || '(No subject)',
    from: getHeader(headers, 'From') || 'Unknown sender',
    to: getHeader(headers, 'To'),
    date: displayDate,
    snippet: raw.snippet ?? '',
    bodyText: extractBodyText(raw.payload) || raw.snippet || '',
  };
}

async function gmailFetch<T>(
  token: string,
  path: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(`${GMAIL_API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
  });

  if (res.status === 401) {
    throw new GmailAuthError();
  }
  if (!res.ok) {
    let message = `Gmail request failed (${res.status}).`;
    try {
      const errJson = (await res.json()) as { error?: { message?: string } };
      if (errJson?.error?.message) message = errJson.error.message;
    } catch {
      // keep default message
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export async function listGmailMessages(
  token: string,
  folder: GmailFolder,
  searchQuery = '',
  maxResults = 15
): Promise<GmailMessageSummary[]> {
  const params = new URLSearchParams({
    maxResults: String(maxResults),
    labelIds: folder,
  });
  if (searchQuery.trim()) {
    params.set('q', searchQuery.trim());
  }

  const list = await gmailFetch<{ messages?: { id: string; threadId: string }[] }>(
    token,
    `/messages?${params.toString()}`
  );

  if (!list.messages?.length) {
    return [];
  }

  const details = await Promise.all(
    list.messages.map((m) =>
      gmailFetch<GmailRawMessage>(token, `/messages/${encodeURIComponent(m.id)}?format=full`)
    )
  );

  return details.map(toSummary);
}

export async function sendGmailMessage(
  token: string,
  payload: {
    to: string;
    subject: string;
    body: string;
    threadId?: string;
    inReplyTo?: string;
  }
): Promise<{ id: string; threadId: string }> {
  const sanitizeHeader = (value: string) => value.replace(/[\r\n]+/g, ' ').trim();
  const safeTo = sanitizeHeader(payload.to);
  const safeSubject = sanitizeHeader(payload.subject);

  const lines = [
    `To: ${safeTo}`,
    `Subject: ${safeSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
  ];

  if (payload.inReplyTo) {
    lines.push(`In-Reply-To: ${sanitizeHeader(payload.inReplyTo)}`);
  }

  lines.push('', payload.body);

  const raw = encodeBase64Url(lines.join('\r\n'));

  return gmailFetch<{ id: string; threadId: string }>(token, '/messages/send', {
    method: 'POST',
    body: JSON.stringify({
      raw,
      ...(payload.threadId ? { threadId: payload.threadId } : {}),
    }),
  });
}

export async function trashGmailMessage(token: string, messageId: string): Promise<void> {
  await gmailFetch(token, `/messages/${encodeURIComponent(messageId)}/trash`, {
    method: 'POST',
  });
}

export async function markGmailMessageRead(
  token: string,
  messageId: string
): Promise<void> {
  await gmailFetch(token, `/messages/${encodeURIComponent(messageId)}/modify`, {
    method: 'POST',
    body: JSON.stringify({
      removeLabelIds: ['UNREAD'],
    }),
  });
}
