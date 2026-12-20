import { useCallback, useEffect, useState } from 'react';
import {
  LogOut,
  Mail,
  PenSquare,
  RefreshCw,
  Reply,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  GmailAuthError,
  listGmailMessages,
  markGmailMessageRead,
  sendGmailMessage,
  trashGmailMessage,
  type GmailFolder,
  type GmailMessageSummary,
} from '../../lib/gmailApi';
import type { PharmacySettings } from '../../types/pharmacy';
import { GoogleSignInButton } from '../ui/GoogleSignInButton';
import { Modal } from '../ui/Modal';
import { ConfirmDialog } from '../ui/ConfirmDialog';

export interface EmailDraft {
  to: string;
  subject: string;
  body: string;
  threadId?: string;
  inReplyTo?: string;
}

interface GmailViewProps {
  settings: PharmacySettings;
  user: User | null;
  token: string | null;
  isCheckingAuth: boolean;
  needsAuth: boolean;
  isSigningIn: boolean;
  authNotice: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onSessionExpired: () => void;
  pendingDraft: EmailDraft | null;
  onClearPendingDraft: () => void;
  onNotify: (message: string) => void;
}

const FOLDERS: { id: GmailFolder; label: string }[] = [
  { id: 'INBOX', label: 'Inbox' },
  { id: 'SENT', label: 'Sent' },
  { id: 'DRAFT', label: 'Drafts' },
  { id: 'TRASH', label: 'Trash' },
];

export function GmailView({
  settings,
  user,
  token,
  isCheckingAuth,
  needsAuth,
  isSigningIn,
  authNotice,
  onSignIn,
  onSignOut,
  onSessionExpired,
  pendingDraft,
  onClearPendingDraft,
  onNotify,
}: GmailViewProps) {
  const [folder, setFolder] = useState<GmailFolder>('INBOX');
  const [searchInput, setSearchInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [messages, setMessages] = useState<GmailMessageSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [loadingList, setLoadingList] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Compose state
  const [composeOpen, setComposeOpen] = useState(false);
  const [draft, setDraft] = useState<EmailDraft>({ to: '', subject: '', body: '' });
  const [composeError, setComposeError] = useState('');
  const [confirmSendOpen, setConfirmSendOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);

  // Trash confirmation state
  const [trashTarget, setTrashTarget] = useState<GmailMessageSummary | null>(null);
  const [isTrashing, setIsTrashing] = useState(false);

  const loadMessages = useCallback(async () => {
    if (!token) return;
    setLoadingList(true);
    setErrorMsg(null);
    try {
      const list = await listGmailMessages(token, folder, activeQuery, 15);
      setMessages(list);
      setSelectedId((prev) =>
        prev && list.some((m) => m.id === prev) ? prev : list[0]?.id ?? ''
      );
    } catch (err) {
      if (err instanceof GmailAuthError) {
        onSessionExpired();
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to load messages from Gmail.'
        );
      }
    } finally {
      setLoadingList(false);
    }
  }, [token, folder, activeQuery, onSessionExpired]);

  useEffect(() => {
    if (token && !needsAuth) {
      void loadMessages();
    }
  }, [token, needsAuth, loadMessages]);

  // Open incoming pre-filled draft (from Receipt or Purchase Order) once signed in
  useEffect(() => {
    if (pendingDraft && token && !needsAuth) {
      setDraft(pendingDraft);
      setComposeError('');
      setComposeOpen(true);
      onClearPendingDraft();
    }
  }, [pendingDraft, token, needsAuth, onClearPendingDraft]);

  const selectedMessage = messages.find((m) => m.id === selectedId) ?? null;

  const handleSelectMessage = async (msg: GmailMessageSummary) => {
    setSelectedId(msg.id);
    if (msg.unread && token) {
      try {
        await markGmailMessageRead(token, msg.id);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msg.id
              ? { ...m, unread: false, labelIds: m.labelIds.filter((l) => l !== 'UNREAD') }
              : m
          )
        );
      } catch (err) {
        if (err instanceof GmailAuthError) onSessionExpired();
      }
    }
  };

  const openBlankCompose = () => {
    setDraft({
      to: '',
      subject: '',
      body: `\n\nRegards,\n${settings.activeStaffName}\n${settings.pharmacyName}\n${settings.phone}`,
    });
    setComposeError('');
    setComposeOpen(true);
  };

  const openReply = (msg: GmailMessageSummary) => {
    const emailMatch = msg.from.match(/<([^>]+)>/);
    const replyAddr = emailMatch ? emailMatch[1] : msg.from;
    const subject = msg.subject.toLowerCase().startsWith('re:')
      ? msg.subject
      : `Re: ${msg.subject}`;
    setDraft({
      to: replyAddr,
      subject,
      body: `\n\n---\nOn ${msg.date}, ${msg.from} wrote:\n${msg.bodyText.slice(0, 600)}`,
      threadId: msg.threadId,
      inReplyTo: msg.id,
    });
    setComposeError('');
    setComposeOpen(true);
  };

  const requestSendConfirmation = () => {
    if (!draft.to.trim() || !draft.to.includes('@')) {
      setComposeError('Enter a valid recipient email address.');
      return;
    }
    if (!draft.subject.trim()) {
      setComposeError('Subject is required.');
      return;
    }
    if (!draft.body.trim()) {
      setComposeError('Message body cannot be empty.');
      return;
    }
    setComposeError('');
    setConfirmSendOpen(true);
  };

  const handleConfirmSend = async () => {
    if (!token) return;
    setIsSending(true);
    try {
      await sendGmailMessage(token, draft);
      setComposeOpen(false);
      setDraft({ to: '', subject: '', body: '' });
      onNotify('Email sent via Gmail.');
      if (folder === 'SENT') {
        void loadMessages();
      }
    } catch (err) {
      if (err instanceof GmailAuthError) {
        onSessionExpired();
      } else {
        setComposeError(
          err instanceof Error ? err.message : 'Failed to send email via Gmail.'
        );
      }
    } finally {
      setIsSending(false);
    }
  };

  const handleConfirmTrash = async () => {
    if (!token || !trashTarget) return;
    setIsTrashing(true);
    try {
      await trashGmailMessage(token, trashTarget.id);
      setMessages((prev) => prev.filter((m) => m.id !== trashTarget.id));
      if (selectedId === trashTarget.id) setSelectedId('');
      onNotify('Message moved to Trash.');
    } catch (err) {
      if (err instanceof GmailAuthError) {
        onSessionExpired();
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : 'Failed to move message to Trash.'
        );
      }
    } finally {
      setIsTrashing(false);
      setTrashTarget(null);
    }
  };

  if (isCheckingAuth) {
    return (
      <div className="flex min-h-[420px] items-center justify-center rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col items-center gap-3 text-slate-500">
          <RefreshCw className="h-5 w-5 animate-spin text-teal-700" />
          <p className="text-sm">Checking Gmail connection...</p>
        </div>
      </div>
    );
  }

  if (needsAuth || !token) {
    return (
      <section className="mx-auto max-w-xl rounded-xl border border-slate-200 bg-white p-8 sm:p-10 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
          <Mail className="h-6 w-6" />
        </div>
        <h2 className="mt-4 font-display text-xl font-semibold text-slate-900">
          Connect Gmail to {settings.pharmacyName}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Sign in with your Google account to read incoming supplier and patient messages,
          email printed sale receipts, send purchase orders, and manage your pharmacy inbox
          with your permission.
        </p>

        <div className="mt-6 flex flex-col items-center gap-3">
          <GoogleSignInButton
            onClick={onSignIn}
            disabled={isSigningIn}
            label={isSigningIn ? 'Connecting...' : 'Sign in with Google'}
          />
          {pendingDraft && (
            <p className="text-xs text-teal-800">
              Your drafted email to <span className="font-mono">{pendingDraft.to || 'recipient'}</span> is ready to open right after you sign in.
            </p>
          )}
          {authNotice && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700">
              {authNotice}
            </p>
          )}
        </div>

        <div className="mt-8 grid grid-cols-1 gap-3 border-t border-slate-100 pt-6 text-left text-xs text-slate-600 sm:grid-cols-3">
          <div>
            <p className="font-semibold text-slate-900">Send Receipts</p>
            <p className="mt-0.5 text-slate-500">Email itemized TZS, KES, or USD receipts straight from POS.</p>
          </div>
          <div>
            <p className="font-semibold text-slate-900">Order Suppliers</p>
            <p className="mt-0.5 text-slate-500">Dispatch purchase orders with quantities and expiry terms.</p>
          </div>
          <div>
            <p className="font-semibold text-slate-900">Manage Inbox</p>
            <p className="mt-0.5 text-slate-500">Read, reply, search, and clean messages safely with confirmation.</p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-4">
      {/* Account & Actions Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5">
        <div className="min-w-0">
          <p className="text-xs text-slate-500">Connected Gmail account</p>
          <p className="truncate font-mono text-sm font-medium text-slate-900">
            {user?.email ?? 'Signed in'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadMessages()}
            disabled={loadingList}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingList ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={openBlankCompose}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap"
          >
            <PenSquare className="h-3.5 w-3.5" />
            Compose
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Folder Tabs & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center rounded-lg bg-slate-200/70 p-1">
          {FOLDERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFolder(f.id)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                folder === f.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setActiveQuery(searchInput);
          }}
          className="flex w-full max-w-sm items-center gap-2"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search Gmail messages..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            Search
          </button>
        </form>
      </div>

      {errorMsg && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => void loadMessages()}
            className="font-semibold underline hover:text-red-900"
          >
            Retry
          </button>
        </div>
      )}

      {/* Split Mail Workspace */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white xl:col-span-5">
          <div className="border-b border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs font-medium text-slate-500">
            {FOLDERS.find((f) => f.id === folder)?.label}
            {!loadingList && (
              <span className="ml-1.5 font-mono tabular-nums">({messages.length})</span>
            )}
          </div>

          {loadingList ? (
            <div className="divide-y divide-slate-100 p-4 space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="animate-pulse pt-3 first:pt-0 space-y-2">
                  <div className="h-3.5 w-2/3 rounded bg-slate-200" />
                  <div className="h-3 w-1/2 rounded bg-slate-100" />
                  <div className="h-3 w-full rounded bg-slate-100" />
                </div>
              ))}
            </div>
          ) : messages.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No messages found in {FOLDERS.find((f) => f.id === folder)?.label}.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
              {messages.map((msg) => {
                const isSelected = msg.id === selectedMessage?.id;
                return (
                  <button
                    key={msg.id}
                    type="button"
                    onClick={() => void handleSelectMessage(msg)}
                    className={`block w-full px-4 py-3.5 text-left transition-colors ${
                      isSelected ? 'bg-teal-50/70' : 'hover:bg-slate-50/80'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <p
                        className={`truncate text-xs ${
                          msg.unread
                            ? 'font-semibold text-slate-900'
                            : 'font-medium text-slate-700'
                        }`}
                      >
                        {folder === 'SENT' ? `To: ${msg.to || '—'}` : msg.from}
                      </p>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                        {msg.date.split(',')[0]}
                      </span>
                    </div>
                    <p
                      className={`mt-1 truncate text-sm ${
                        msg.unread
                          ? 'font-semibold text-slate-900'
                          : 'font-medium text-slate-800'
                      }`}
                    >
                      {msg.subject}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">
                      {msg.snippet}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Reading Pane */}
        <section className="rounded-xl border border-slate-200 bg-white xl:col-span-7">
          {!selectedMessage ? (
            <div className="flex h-full min-h-[320px] items-center justify-center p-8 text-sm text-slate-500">
              Select a message to read its contents.
            </div>
          ) : (
            <div className="flex h-full flex-col">
              <div className="border-b border-slate-200 p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h3 className="text-lg font-semibold text-slate-900">
                    {selectedMessage.subject}
                  </h3>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openReply(selectedMessage)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Reply className="h-3.5 w-3.5" />
                      Reply
                    </button>
                    {folder !== 'TRASH' && (
                      <button
                        type="button"
                        onClick={() => setTrashTarget(selectedMessage)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Trash
                      </button>
                    )}
                  </div>
                </div>
                <div className="mt-3 space-y-1 text-xs text-slate-600">
                  <p>
                    <span className="text-slate-400">From:</span> {selectedMessage.from}
                  </p>
                  {selectedMessage.to && (
                    <p>
                      <span className="text-slate-400">To:</span> {selectedMessage.to}
                    </p>
                  )}
                  <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                    {selectedMessage.date}
                  </p>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-6">
                <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-slate-800">
                  {selectedMessage.bodyText || 'No text content available for this message.'}
                </pre>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Compose Email Modal */}
      <Modal
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        title="Compose Email"
        subtitle={`Sending from ${user?.email ?? 'your Gmail account'}`}
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setComposeOpen(false)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={requestSendConfirmation}
              disabled={isSending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              {isSending ? 'Sending...' : 'Send Email'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {composeError && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {composeError}
            </p>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Recipient Email *
            </label>
            <input
              type="email"
              value={draft.to}
              onChange={(e) => setDraft({ ...draft, to: e.target.value })}
              placeholder="supplier@example.com or patient@example.com"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Subject *
            </label>
            <input
              type="text"
              value={draft.subject}
              onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
              placeholder="Receipt, purchase order, or refill reminder"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Message *
            </label>
            <textarea
              rows={10}
              value={draft.body}
              onChange={(e) => setDraft({ ...draft, body: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm leading-relaxed focus:border-teal-600 focus:outline-none"
            />
          </div>
        </div>
      </Modal>

      {/* Mandatory Confirmation Dialog for Sending Email */}
      <ConfirmDialog
        open={confirmSendOpen}
        title="Confirm Send Email"
        message={`Send "${draft.subject}" to ${draft.to} from ${user?.email ?? 'your Gmail account'}?`}
        confirmLabel="Confirm & Send"
        onCancel={() => setConfirmSendOpen(false)}
        onConfirm={() => {
          void handleConfirmSend();
        }}
      />

      {/* Mandatory Confirmation Dialog for Moving Message to Trash */}
      <ConfirmDialog
        open={trashTarget !== null}
        title="Move Email to Trash"
        message={
          trashTarget
            ? `Move "${trashTarget.subject}" from ${trashTarget.from} to Gmail Trash?`
            : ''
        }
        confirmLabel={isTrashing ? 'Moving...' : 'Move to Trash'}
        danger
        onCancel={() => setTrashTarget(null)}
        onConfirm={() => {
          void handleConfirmTrash();
        }}
      />
    </div>
  );
}
