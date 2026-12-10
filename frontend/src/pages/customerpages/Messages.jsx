import { useCallback, useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Check, CheckCheck, CircleUserRound, Paperclip, Send, X } from 'lucide-react';
import { apiFetch, isDemoMode } from '../../lib/api';
import { useApp } from '../../contexts/AppContext';
import useDraggablePanel from '../../hooks/useDraggablePanel';
import './Messages.css';

const STAFF_NAME = 'Rentify Staff';
const REFRESH_INTERVAL = 5000;

function formatTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function isImageAttachment(url, name) {
  return /\.(png|jpe?g|gif|webp)$/i.test(name || url || '');
}

function formatPreview(conversation) {
  return conversation?.lastMessage || 'Start a conversation';
}

async function readResponse(response, fallback) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || data.detail || data.title || fallback);
  return data;
}

export default function Messages({ isOpen, onClose }) {
  const { user, refreshUnreadMessageCount, messageError } = useApp();
  const isStaffOrAdmin = user?.role === 'Owner' || user?.role === 'Admin' || user?.role === 'Staff';
  const {
    panelRef,
    positionStyle,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
  } = useDraggablePanel({
    storageKey: 'rentify_messages_panel_position',
    isOpen,
  });
  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messageText, setMessageText] = useState('');
  const [attachment, setAttachment] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState('');
  const threadRef = useRef(null);
  const fileInputRef = useRef(null);
  const inboxLoadingRef = useRef(false);
  const activeConversationIdRef = useRef(null);
  const activeConversation = conversations.find(item => item.id === activeConversationId) || null;

  useEffect(() => {
    activeConversationIdRef.current = activeConversationId;
  }, [activeConversationId]);

  const loadThread = useCallback(async (conversationId) => {
    const response = await apiFetch(`/api/messages/${conversationId}`);
    const data = await readResponse(response, 'Unable to load your conversation.');
    if (!Array.isArray(data.messages)) {
      throw new Error('The conversation response is invalid.');
    }

    if (data.conversation) {
      setConversations(previous => previous.map(item =>
        item.id === conversationId ? data.conversation : item,
      ));
    }
    setMessages(data.messages);
    await refreshUnreadMessageCount();
  }, [refreshUnreadMessageCount]);

  const loadInbox = useCallback(async (showLoading = false) => {
    if (isDemoMode) {
      setError('Real Staff messages require the connected messaging service. Set VITE_DEMO_MODE=false and sign in to your account.');
      setIsLoading(false);
      return;
    }
    if (inboxLoadingRef.current) return;

    inboxLoadingRef.current = true;
    if (showLoading) setIsLoading(true);
    try {
      let response = await apiFetch('/api/messages');
      let data = await readResponse(response, 'Unable to load your conversation.');
      if (!Array.isArray(data.conversations)) {
        throw new Error('Your inbox response is invalid.');
      }

      if (!isStaffOrAdmin && data.conversations.length === 0) {
        response = await apiFetch('/api/messages/conversations', { method: 'POST' });
        await readResponse(response, 'Unable to start your Staff conversation.');
        response = await apiFetch('/api/messages');
        data = await readResponse(response, 'Unable to load your conversation.');
      }

      if (!Array.isArray(data.conversations) || (!isStaffOrAdmin && data.conversations.length > 1)) {
        throw new Error('Your inbox response did not contain exactly one Staff conversation.');
      }

      let nextConversations = [...data.conversations];
      if (!isStaffOrAdmin) {
        try {
          const supRes = await apiFetch('/api/messages/support-threads');
          if (supRes.ok) {
            const supData = await supRes.json();
            if (Array.isArray(supData.threads)) {
              for (const st of supData.threads) {
                const lastSup = st.messages?.[st.messages.length - 1];
                nextConversations.push({
                  id: `support-${st.requestId}`,
                  isSupportThread: true,
                  supportStatus: st.status,
                  otherParticipantName: st.subject || `Support #${st.requestId}`,
                  lastMessage: lastSup?.text || (lastSup?.attachmentName ? `📎 ${lastSup.attachmentName}` : ''),
                  unreadCount: 0,
                  ownerOnline: st.status === 'open',
                  lastMessageAt: lastSup?.sentAt || st.createdAt,
                  supportMessages: st.messages || [],
                });
              }
            }
          }
        } catch { /* keep direct staff thread if support-threads fails */ }
      }

      const nextConversation = nextConversations.find(
        item => item.id === activeConversationIdRef.current,
      ) || nextConversations[0] || null;
      setConversations(nextConversations);
      setActiveConversationId(nextConversation?.id ?? null);
      if (nextConversation) {
        if (nextConversation.isSupportThread) {
          setMessages(nextConversation.supportMessages || []);
        } else {
          await loadThread(nextConversation.id);
        }
      } else {
        setMessages([]);
      }
      setError('');
    } catch (loadError) {
      setError(loadError.message || 'Unable to load your conversation.');
      console.error('Unable to load Staff-Customer messages:', loadError);
    } finally {
      inboxLoadingRef.current = false;
      if (showLoading) setIsLoading(false);
    }
  }, [isStaffOrAdmin, loadThread]);

  useEffect(() => {
    if (!isOpen) return undefined;

    loadInbox(true);
    if (isDemoMode) return undefined;

    const timer = window.setInterval(() => loadInbox(false), REFRESH_INTERVAL);
    const handleFocus = () => loadInbox(false);
    window.addEventListener('focus', handleFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', handleFocus);
    };
  }, [isOpen, loadInbox]);

  useEffect(() => {
    const thread = threadRef.current;
    if (thread) thread.scrollTop = thread.scrollHeight;
  }, [messages]);

  const selectConversation = async (item) => {
    setActiveConversationId(item.id);
    if (item.isSupportThread) {
      setMessages(item.supportMessages || []);
      setError('');
      return;
    }
    setIsLoading(true);
    setError('');
    try {
      await loadThread(item.id);
    } catch (loadError) {
      setError(loadError.message || 'Unable to load your conversation.');
      console.error('Unable to load Staff-Customer messages:', loadError);
    } finally {
      setIsLoading(false);
    }
  };

  const sendMessage = async (event) => {
    event.preventDefault();
    const text = messageText.trim();
    if (!activeConversation || (!text && !attachment) || isSending) return;

    setIsSending(true);
    setError('');
    try {
      const body = new FormData();
      body.append('text', text);
      if (attachment) body.append('attachment', attachment);

      const response = await apiFetch(`/api/messages/${activeConversation.id}`, {
        method: 'POST',
        body,
      });
      await readResponse(response, 'Unable to send your message.');
      setMessageText('');
      setAttachment(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      await loadInbox(false);
    } catch (sendError) {
      setError(sendError.message || 'Unable to send your message.');
      console.error('Unable to send Staff-Customer message:', sendError);
    } finally {
      setIsSending(false);
    }
  };

  const staffOnline = activeConversation?.ownerOnline === true;
  const conversationTitle = activeConversation
    ? (isStaffOrAdmin || activeConversation.isSupportThread ? activeConversation.otherParticipantName : STAFF_NAME)
    : (isStaffOrAdmin ? 'Select a conversation' : STAFF_NAME);
  const showInboxSidebar = isStaffOrAdmin || conversations.length > 1;

  return isOpen ? (
    <section
      id="messages-floating-panel"
      className="messages-floating-panel"
      ref={panelRef}
      style={positionStyle}
      role="dialog"
      aria-modal="false"
      aria-label="Messages"
    >
      <header
        className="messages-panel-header"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
      >
        <h1>Messages</h1>
        <button type="button" onClick={onClose} aria-label="Close messages">
          <X size={19} />
        </button>
      </header>
      <div className="messages-workspace">
        {showInboxSidebar && <aside className="messages-inbox" aria-label="Conversations">
          {conversations.map((item) => {
            const unreadCount = Number.isInteger(item.unreadCount) ? item.unreadCount : 0;
            const itemOnline = item.ownerOnline === true;
            return (
              <button
                key={item.id}
                type="button"
                className="messages-conversation-card"
                aria-current={item.id === activeConversation?.id ? 'true' : undefined}
                onClick={() => selectConversation(item)}
              >
                <span className="messages-owner-avatar" aria-hidden="true">
                  <CircleUserRound />
                  <span className={`messages-presence-dot${itemOnline ? ' is-online' : ''}`} />
                </span>
                <span className="messages-conversation-details">
                  <span className="messages-conversation-topline">
                    <span className="messages-conversation-name">
                      {isStaffOrAdmin || item.isSupportThread ? item.otherParticipantName : STAFF_NAME}
                    </span>
                    <span className="messages-timestamp">{formatTime(item.lastMessageAt)}</span>
                  </span>
                  <span className="messages-conversation-topline">
                    <span className="messages-preview">{formatPreview(item)}</span>
                    {unreadCount > 0 && (
                      <span className="messages-unread" aria-label={`${unreadCount} unread messages`}>
                        {unreadCount > 99 ? '99+' : unreadCount}
                      </span>
                    )}
                  </span>
                </span>
              </button>
            );
          })}
          {isStaffOrAdmin && conversations.length === 0 && !isLoading && !error && (
            <p className="messages-empty-inbox">Customer conversations will appear here.</p>
          )}
        </aside>}

        <section className="messages-chat" aria-label={`Conversation with ${conversationTitle}`}>
          <header className="messages-chat-header">
            <span className="messages-owner-avatar" aria-hidden="true">
              <CircleUserRound />
              <span className={`messages-presence-dot${staffOnline ? ' is-online' : ''}`} />
            </span>
            <div>
              <h2 className="messages-chat-title">{conversationTitle}</h2>
              <p className={`messages-chat-status${staffOnline ? ' is-online' : ''}`}>
                {activeConversation ? (staffOnline ? 'Online' : 'Offline') : 'No active conversation'}
              </p>
            </div>
          </header>

          <div className="messages-thread" ref={threadRef} aria-live="polite">
            {isLoading ? (
              <div className="messages-empty" role="status">Loading your conversation…</div>
            ) : messages.length === 0 ? (
              <div className="messages-empty">
                <CircleUserRound size={32} aria-hidden="true" />
                <strong>
                  {activeConversation
                    ? 'No messages yet'
                    : isStaffOrAdmin
                      ? 'No customer conversations yet'
                      : 'Your Staff conversation is not available'}
                </strong>
                <span>
                  {activeConversation
                    ? 'Send a message to our staff team for support, complaints, or listing inquiries.'
                    : isStaffOrAdmin
                      ? 'New customer messages will appear in this inbox.'
                      : 'A Staff account must be configured before messaging is available.'}
                </span>
              </div>
            ) : (
              messages.map((message) => {
                const isCustomerMessage = isStaffOrAdmin ? !message.isMine : message.isMine;
                return (
                  <div
                    key={message.id}
                    className={`messages-bubble-row${isCustomerMessage ? ' is-customer' : ''}`}
                  >
                    <article className="messages-bubble">
                      {message.text && <p className="messages-bubble-text">{message.text}</p>}
                      {message.attachmentUrl && (
                        isImageAttachment(message.attachmentUrl, message.attachmentName) ? (
                          <a
                            className="messages-attachment-link"
                            href={message.attachmentUrl}
                            target="_blank"
                            rel="noreferrer"
                            style={{ display: 'block', marginTop: message.text ? 6 : 0 }}
                          >
                            <img
                              src={message.attachmentUrl}
                              alt={message.attachmentName || 'Attachment'}
                              style={{ maxWidth: 210, maxHeight: 160, borderRadius: 8, objectFit: 'cover', display: 'block' }}
                            />
                          </a>
                        ) : (
                          <a
                            className="messages-attachment-link"
                            href={message.attachmentUrl}
                            target="_blank"
                            rel="noreferrer"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: message.text ? 6 : 0, textDecoration: 'underline' }}
                          >
                            <Paperclip size={13} />
                            {message.attachmentName || 'View attachment'}
                          </a>
                        )
                      )}
                      <div className="messages-message-meta">
                        <time dateTime={message.sentAt}>{formatTime(message.sentAt)}</time>
                        {message.isMine && (
                          <span aria-label={message.isRead ? 'Read' : 'Sent'}>
                            {message.isRead ? <CheckCheck size={13} /> : <Check size={13} />}
                          </span>
                        )}
                      </div>
                    </article>
                  </div>
                );
              })
            )}
          </div>

          {(error || messageError) && (
            <p className="messages-error" role="alert">{error || messageError}</p>
          )}

          {attachment && (
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
              padding: '6px 12px', fontSize: 12, borderTop: '1px solid var(--line-1, rgba(148,163,184,0.2))',
              background: 'rgba(59, 130, 246, 0.08)',
            }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                <Paperclip size={13} />
                {attachment.name}
              </span>
              <button
                type="button"
                aria-label="Remove attachment"
                onClick={() => {
                  setAttachment(null);
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 2, display: 'inline-flex' }}
              >
                <X size={14} />
              </button>
            </div>
          )}

          {!activeConversation?.isSupportThread && (
          <form className="messages-composer" onSubmit={sendMessage}>
            <input
              ref={fileInputRef}
              className="messages-file-input"
              type="file"
              accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv"
              onChange={(event) => setAttachment(event.target.files?.[0] || null)}
              aria-label="Choose an attachment"
            />
            <button
              className="messages-attachment-button"
              type="button"
              aria-label="Attach a file"
              disabled={!activeConversation || isSending}
              onClick={() => fileInputRef.current?.click()}
            >
              <Paperclip size={18} />
            </button>
            <input
              className="messages-composer-input"
              value={messageText}
              onChange={(event) => setMessageText(event.target.value)}
              placeholder={attachment ? attachment.name : 'Write a message…'}
              aria-label="Write a message"
              maxLength={4000}
              disabled={!activeConversation || isSending}
            />
            <button
              className="messages-send-button"
              type="submit"
              aria-label="Send message"
              disabled={!activeConversation || isSending || (!messageText.trim() && !attachment)}
            >
              <Send size={17} />
            </button>
          </form>
          )}
        </section>
      </div>
    </section>
  ) : null;
}

Messages.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
}
