import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, LifeBuoy, MessageSquare, Phone, Mail, FileText, ChevronDown, ChevronUp, SendHorizonal, CheckCircle2 } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { apiFetch, isDemoMode } from '../../lib/api';
import { getApiErrorMessage } from '../../lib/apiErrors';
import { createCustomerComplaint } from '../../lib/staffMessages';

export default function HelpSupport() {
  const navigate = useNavigate();
  const { user, isLoggedIn } = useApp();
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const fileComplaint = async (event) => {
    event.preventDefault();
    if (!message.trim()) {
      setError('Please write a short message so the staff team can help.');
      return;
    }
    setSending(true);
    setError('');
    setSent(false);
    try {
      if (isDemoMode) {
        createCustomerComplaint({
          customerName: user?.name || '',
          customerEmail: user?.email || '',
          subject: subject || 'Customer complaint',
          message,
        });
      } else {
        const response = await apiFetch('/api/support/requests', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            category: 'other',
            subject: (subject || 'Customer complaint').trim(),
            message: message.trim(),
          }),
        });
        if (!response.ok) {
          throw new Error(await getApiErrorMessage(response, 'Could not send your message to the staff team.'));
        }
      }
      setSubject('');
      setMessage('');
      setSent(true);
    } catch (err) {
      setError(err.message || 'Could not send your message to the staff team.');
    } finally {
      setSending(false);
    }
  };
  const [faqs, setFaqs] = useState([
    {
      question: 'How do I create an account?',
      answer: 'Click the Sign Up button, enter your email and password, and verify your email address.',
      open: false,
    },
    {
      question: 'What payment methods are accepted?',
      answer: 'We accept credit/debit cards (Visa, Mastercard, Amex), PayPal, and bank transfers.',
      open: false,
    },
    {
      question: 'How do I cancel a booking?',
      answer: 'Go to My Rentals, select the booking, and click Cancel. Follow the prompts for cancellation reasons.',
      open: false,
    },
    {
      question: 'What if I have an issue with my rental?',
      answer: 'Contact Rentify Support using the Contact Support or Submit a Request options below, or call our support team at +1 (800) 555-1234.',
      open: false,
    },
  ]);

  const toggleFAQ = (index) => {
    setFaqs(faqs.map((faq, i) => (
      i === index ? { ...faq, open: !faq.open } : faq
    )));
  };

  return (
    <div className="page">
      {/* Header */}
      <div style={{
        background: 'var(--surface)', padding: '16px 20px',
        display: 'flex', alignItems: 'center', gap: 12,
        borderBottom: '1px solid var(--line-1)', position: 'sticky', top: 0, zIndex: 50,
      }}>
        <button onClick={() => navigate(-1)} aria-label="Go back" style={{ padding: 4, transition: 'all 0.15s' }}
          onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.05)'; }}
          onMouseLeave={e => { e.currentTarget.style.transform = ''; }}>
          <ChevronLeft size={24} color="var(--ink-1)" />
        </button>
        <span style={{ fontWeight: 700, fontSize: 18 }}>Help & Support</span>
      </div>

      {/* Hero Section */}
      <div style={{
        background: 'linear-gradient(135deg, var(--primary), var(--highlight))',
        padding: '32px 20px', textAlign: 'center', color: 'white',
      }}>
        <LifeBuoy size={48} strokeWidth={1.5} style={{ margin: '0 auto 16px' }} />
        <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 8 }}>Need Help?</h1>
        <p style={{ fontSize: 16, opacity: 0.9, marginBottom: 24 }}>We're here to assist you with any questions or issues.</p>
        <button className="btn-primary" onClick={() => navigate('/submit-request')} style={{
          background: 'var(--surface)', color: 'var(--accent)', padding: '12px 24px',
          borderRadius: 'var(--radius-sm)', fontWeight: 600,
          transition: 'all 0.15s',
        }}
        onMouseEnter={e => { e.currentTarget.style.background = 'var(--surface-1)'; e.currentTarget.style.transform = 'translateY(-1px)'; }}
        onMouseLeave={e => { e.currentTarget.style.background = ''; e.currentTarget.style.transform = ''; }}>
          Contact Support
        </button>
      </div>

      {/* FAQ Section */}
      <div style={{ padding: '24px 20px' }}>
        <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 16 }}>Frequently Asked Questions</h2>
        <div style={{ borderRadius: 'var(--radius-lg)', overflow: 'hidden', border: '1px solid var(--line-1)' }}>
          {faqs.map((faq, index) => (
            <div key={index}>
              <button
                onClick={() => toggleFAQ(index)}
                style={{
                  width: '100%', padding: '16px 20px', background: 'var(--surface)', border: 'none',
                  borderBottom: index < faqs.length - 1 ? '1px solid var(--line-2)' : 'none',
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  textAlign: 'left', cursor: 'pointer',
                  transition: 'all 0.15s',
                }}
                onMouseEnter={e => { e.currentTarget.style.background = 'var(--surface-1)'; }}
                onMouseLeave={e => { e.currentTarget.style.background = ''; }}
              >
                <span style={{ fontSize: 16, fontWeight: 500, color: 'var(--ink-1)' }}>{faq.question}</span>
                {faq.open ? <ChevronUp size={20} color="var(--ink-3)" /> : <ChevronDown size={20} color="var(--ink-3)" />}
              </button>
              {faq.open && (
                <div style={{
                  padding: '12px 20px', background: 'var(--surface-2)', borderTop: '1px solid var(--line-2)',
                }}>
                  <p style={{ fontSize: 14, color: 'var(--ink-2)', lineHeight: 1.6 }}>{faq.answer}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Contact Options */}
      <div style={{ padding: '0 20px 24px' }}>
        <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 16 }}>Contact Us</h2>
        <div style={{ display: 'grid', gap: 12 }}>
          {[
            { icon: MessageSquare, label: 'Live Chat', desc: 'Available 24/7', action: () => navigate('/messages') },
            { icon: Phone, label: 'Call Us', desc: '+1 (800) 555-1234', action: () => window.location.href = 'tel:+18005551234' },
            { icon: Mail, label: 'Email Support', desc: 'support@rentify.app', action: () => window.location.href = 'mailto:support@rentify.app' },
            { icon: FileText, label: 'Submit a Request', desc: 'Get help via email', action: () => navigate('/submit-request') },
          ].map((option, index) => (
            <button
              key={index}
              onClick={option.action}
              style={{
                display: 'flex', alignItems: 'center', gap: 12,
                padding: '16px', background: 'var(--surface)', borderRadius: 'var(--radius-md)',
                border: '1px solid var(--line-1)', width: '100%', cursor: 'pointer',
                transition: 'all 0.15s',
              }}
              onMouseEnter={e => { e.currentTarget.style.background = 'var(--surface-1)'; e.currentTarget.style.borderColor = 'var(--accent-line)'; }}
              onMouseLeave={e => { e.currentTarget.style.background = ''; e.currentTarget.style.borderColor = ''; }}
            >
              <option.icon size={24} color="var(--accent)" />
              <div>
                <p style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink-1)' }}>{option.label}</p>
                <p style={{ fontSize: 14, color: 'var(--ink-3)' }}>{option.desc}</p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Message the Staff Team */}
      <div style={{ padding: '0 20px 24px' }}>
        <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>Message the Staff Team</h2>
        <p style={{ fontSize: 14, color: 'var(--ink-3)', marginBottom: 16, lineHeight: 1.5 }}>
          Having a problem with a rental? Send your complaint directly to the staff team and they&apos;ll reply right here.
        </p>
        {sent ? (
          <div style={{
            display: 'flex', alignItems: 'center', gap: 10,
            padding: '14px 16px', borderRadius: 'var(--radius-md)',
            background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.35)',
            color: 'var(--ink-1)', fontSize: 14, fontWeight: 500,
          }}>
            <CheckCircle2 size={20} color="#059669" />
            <span>Sent! The staff team will reply as soon as they can.</span>
          </div>
        ) : !isLoggedIn ? (
          <div style={{
            padding: '16px', borderRadius: 'var(--radius-md)',
            border: '1px dashed var(--line-1)', background: 'var(--surface)',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
            fontSize: 14, color: 'var(--ink-2)',
          }}>
            <span>Sign in to send a complaint to the staff team.</span>
            <button className="btn-primary" onClick={() => navigate('/login')}
              style={{ padding: '10px 18px', borderRadius: 'var(--radius-sm)', fontWeight: 600 }}>
              Sign in
            </button>
          </div>
        ) : (
          <form onSubmit={fileComplaint} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject (e.g. Damaged camera lens)"
              maxLength={120}
              style={{
                width: '100%', boxSizing: 'border-box', padding: '12px 14px',
                borderRadius: 'var(--radius-md)', border: '1px solid var(--line-1)',
                background: 'var(--surface)', color: 'var(--ink-1)', fontSize: 14,
              }}
            />
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Describe what happened — a staff member will get back to you."
              rows={4}
              required
              style={{
                width: '100%', boxSizing: 'border-box', padding: '12px 14px',
                borderRadius: 'var(--radius-md)', border: '1px solid var(--line-1)',
                background: 'var(--surface)', color: 'var(--ink-1)', fontSize: 14,
                resize: 'vertical', fontFamily: 'inherit',
              }}
            />
            {error && <p style={{ fontSize: 13, color: 'var(--accent, #EF4444)', fontWeight: 500 }}>{error}</p>}
            <button
              type="submit"
              disabled={sending || !message.trim()}
              style={{
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                padding: '12px 20px', borderRadius: 'var(--radius-md)', border: 'none',
                background: 'var(--accent)', color: '#fff', fontSize: 14, fontWeight: 600,
                cursor: 'pointer', opacity: sending || !message.trim() ? 0.55 : 1,
                alignSelf: 'flex-start',
              }}
            >
              <SendHorizonal size={16} />
              {sending ? 'Sending…' : 'Send to staff'}
            </button>
          </form>
        )}
      </div>

      <div style={{ height: 100 }} />
    </div>
  );
}