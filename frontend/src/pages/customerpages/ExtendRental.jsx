import { useState, useEffect } from 'react';
import PropTypes from 'prop-types';
import { useParams, useNavigate } from 'react-router-dom';
import { Calendar, AlertCircle, CheckCircle, Loader2, Smartphone, Wallet, Truck, ChevronLeft, ChevronRight } from 'lucide-react';
import { mockItems } from '../../data/mockData';
import { useApp } from '../../contexts/AppContext';
import RentifyModal from '../../components/RentifyModal';
import { createExtensionRequest } from '../../lib/extensionRequests';
import { getPaymentDetailsForSubtotal, PAYMENT_METHODS } from './Reserve';
import './ExtendRental.css';

export default function ExtendRental({ rentalId, onClose } = {}) {
  const { id: routeRentalId } = useParams();
  const id = rentalId ?? routeRentalId;
  const navigate = useNavigate();
  const { rentals, items, addNotification, updateRental, user } = useApp();
  const closeModal = onClose || (() => navigate('/my-rentals'));

  const rental = rentals.find(r => String(r.id) === String(id));
  const allItems = items.length > 0 ? items : mockItems;
  const item = rental ? allItems.find(i => i.id === rental.itemId || i.title === rental.item) : null;

  const [step, setStep] = useState(1); // 1: dates, 2: review, 3: payment
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [termsModalOpen, setTermsModalOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('gcash');
  const [processing, setProcessing] = useState(false);
  const [submissionError, setSubmissionError] = useState('');
  const [showCalendar, setShowCalendar] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(new Date());
  const [selecting, setSelecting] = useState('start');

  const parseRentalDate = dateStr => {
    if (!dateStr) return null;
    const text = String(dateStr).trim();
    const monthDay = text.match(/^([A-Za-z]{3,})\s+(\d{1,2})$/);
    const date = new Date(monthDay ? `${text}, ${new Date().getFullYear()}` : text);
    return Number.isNaN(date.getTime()) ? null : date;
  };

  const toDateInput = date => {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
    const localDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    return `${localDate.getFullYear()}-${String(localDate.getMonth() + 1).padStart(2, '0')}-${String(localDate.getDate()).padStart(2, '0')}`;
  };
  const fromDateInput = value => value ? new Date(`${value}T00:00:00`) : null;
  const formatDateInput = value => {
    const date = fromDateInput(value);
    return date ? date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—';
  };
  const rentalStartDate = parseRentalDate(rental?.startDate);
  const rentalEndDate = parseRentalDate(rental?.endDate);
  const originalStartDate = toDateInput(rentalStartDate);
  const originalEndDate = toDateInput(rentalEndDate);

  useEffect(() => {
    if (originalEndDate) {
      const start = fromDateInput(originalEndDate);
      const end = fromDateInput(originalEndDate);
      end.setDate(end.getDate() + 1);
      const initialStart = toDateInput(start);
      setStartDate(initialStart);
      setEndDate(toDateInput(end));
      setCalendarMonth(start);
      setSelecting('start');
    }
  // Initialize once for each selected rental; date edits should not reset the form.
  }, [id, originalEndDate]);

  const totalDays = startDate && endDate
    ? Math.max(0, (Date.parse(`${endDate}T00:00:00.000Z`) - Date.parse(`${startDate}T00:00:00.000Z`)) / 86400000)
    : 0;
  const totalPrice = totalDays > 0 && item ? totalDays * Number(item.price) : 0;

  // Derive icon and label from the shared PAYMENT_METHODS list; fee
  // calculation delegates to Reserve's getPaymentDetailsForSubtotal.
  const paymentMethodMeta = PAYMENT_METHODS.find(m => m.id === paymentMethod) || PAYMENT_METHODS[0];
  const paymentIcon = paymentMethodMeta.icon === 'truck'
    ? <Truck size={20} />
    : paymentMethodMeta.icon === 'wallet'
      ? <Wallet size={20} />
      : <Smartphone size={20} />;
  const rawDetails = getPaymentDetailsForSubtotal(paymentMethod, totalPrice);
  const paymentDetails = {
    ...rawDetails,
    // Alias damageInsurance to tax so existing render references keep working.
    tax: rawDetails.damageInsurance,
    label: paymentMethodMeta.label,
    icon: paymentIcon,
    description: paymentMethodMeta.desc,
  };

  const handleExtend = async () => {
    if (!user?.id) {
      setSubmissionError('Sign in before submitting an extension request.');
      return;
    }
    if (!rental || !item || !startDate || !endDate || totalDays <= 0 || !originalStartDate || !originalEndDate) {
      setSubmissionError('Select valid extension dates before submitting.');
      return;
    }
    setProcessing(true);
    try {
      const extensionRequest = createExtensionRequest({
        rentalId: rental.id,
        customerId: user.id,
        customerName: user.name || user.fullName || user.email,
        customerEmail: user.email,
        productName: item.title,
        originalStartDate,
        originalEndDate,
        requestedStartDate: startDate,
        requestedEndDate: endDate,
        extensionDays: totalDays,
        rentalAmount: totalPrice,
        serviceFee: paymentDetails.serviceFee,
        tax: paymentDetails.tax,
        additionalAmount: paymentDetails.total,
        paymentMethod,
      });

      updateRental(rental.id, {
        extensionStatus: 'pending',
        extensionRequestId: extensionRequest.id,
        extendedEndDate: endDate,
        extensionPending: true,
      });
      addNotification({
        type: 'extension_requested',
        title: 'Extension Request Submitted',
        message: `Your extension request for ${item.title} is pending admin approval.`,
      });
      setProcessing(false);
      if (onClose) onClose();
      navigate('/my-rentals', { state: { activeRentalTab: 'submitted' } });
    } catch (error) {
      setSubmissionError(error.message || 'Unable to submit your extension request.');
      setProcessing(false);
    }
  };

  const renderCalendar = () => {
    const monthStart = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
    const monthEnd = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0);
    const startDay = monthStart.getDay();
    const daysInMonth = monthEnd.getDate();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const minDate = fromDateInput(originalEndDate) || today;
    minDate.setHours(0, 0, 0, 0);

    const days = [];
    // Empty cells for start of month
    for (let i = 0; i < startDay; i++) days.push(<div key={`empty-${i}`} />);

    for (let d = 1; d <= daysInMonth; d++) {
      const date = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), d);
      const dateStr = toDateInput(date);
      const isPast = date < minDate;
      const isStart = dateStr === startDate;
      const isEnd = dateStr === endDate;
      const isInRange = startDate && endDate && date > fromDateInput(startDate) && date < fromDateInput(endDate);
      const isSelected = isStart || isEnd;

      days.push(
        <button
          key={d}
          onClick={() => !isPast && handleDateSelect(dateStr)}
          disabled={isPast}
          style={{
            width: 36, height: 36,
            border: 'none',
            fontSize: 13, fontWeight: isSelected ? 700 : 500,
            color: isPast ? 'var(--ink-2)' : isSelected ? 'white' : isInRange ? 'var(--accent)' : 'var(--ink-1)',
            backgroundColor: isStart ? 'var(--accent)' : isEnd ? 'var(--accent)' : isInRange ? 'var(--accent-softer)' : 'transparent',
            borderRadius: isStart ? 'var(--radius-sm) 0 0 var(--radius-sm)' : isEnd ? '0 var(--radius-sm) var(--radius-sm) 0' : isInRange ? 0 : 'var(--radius-sm)',
            cursor: isPast ? 'not-allowed' : 'pointer',
            transition: 'all 0.15s',
          }}
          onMouseEnter={e => {
            if (!isPast) {
              e.currentTarget.style.backgroundColor = isStart ? 'var(--accent)' : isEnd ? 'var(--accent)' : isInRange ? 'var(--accent-soft)' : 'transparent';
              e.currentTarget.style.transform = 'scale(1.05)';
            }
          }}
          onMouseLeave={e => {
            if (!isPast) {
              e.currentTarget.style.backgroundColor = '';
              e.currentTarget.style.transform = '';
            }
          }}
        >
          {d}
        </button>
      );
    }
    return days;
  };

  const handleDateSelect = (dateStr) => {
    if (selecting === 'start') {
      if (dateStr < originalEndDate) return;
      setStartDate(dateStr);
      if (!endDate || endDate <= dateStr) {
        const next = fromDateInput(dateStr);
        next.setDate(next.getDate() + 1);
        setEndDate(toDateInput(next));
      }
      setSelecting('end');
    } else {
      if (dateStr <= startDate || dateStr < originalEndDate) return;
      setEndDate(dateStr);
      setSelecting('start');
    }
    setCalendarMonth(fromDateInput(dateStr));
    setSubmissionError('');
  };

  const handleDateInputChange = (field, value) => {
    if (!value) {
      if (field === 'start') setStartDate('');
      else setEndDate('');
      setSubmissionError('');
      return;
    }

    if (field === 'start') {
      if (value < originalEndDate) return;
      setStartDate(value);
      if (!endDate || endDate <= value) {
        const next = fromDateInput(value);
        next.setDate(next.getDate() + 1);
        setEndDate(toDateInput(next));
      }
      setSelecting('end');
    } else {
      if (value <= startDate || value < originalEndDate) return;
      setEndDate(value);
      setSelecting('start');
    }
    setCalendarMonth(fromDateInput(value));
    setSubmissionError('');
  };

  if (!rental || !item) {
  return (
    <div className="page" style={{ padding: '60px 20px', textAlign: 'center' }}>
      <p style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink-1)', marginBottom: 8 }}>Rental not found</p>
      <p style={{ fontSize: 14, color: 'var(--ink-3)', marginBottom: 20 }}>This rental no longer exists.</p>
      <button className="btn-primary" onClick={() => navigate('/my-rentals')}>Back to My Rentals</button>
    </div>
  );
}

  const steps = [
    { num: 1, label: 'Dates' },
    { num: 2, label: 'Review' },
    { num: 3, label: 'Payment' },
  ];

  return (
    <>
    <RentifyModal
      title="Extend Rental"
      subtitle={item.title}
      icon={Calendar}
      onClose={closeModal}
      closeLabel="Close extension"
      closeDisabled={processing}
      maxWidth="600px"
      className="extend-rental-modal"
    >
      {/* Progress Steps with connector lines */}
      <div className="extend-rental-steps">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          {steps.map((s, i) => (
            <div key={s.num} style={{ flex: 1, textAlign: 'center', position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              {i < steps.length - 1 && (
                <div style={{
                  position: 'absolute', top: 10, left: 'calc(50% + 11px)', right: 'calc(50% + 11px)',
                  height: 2, background: step > i + 1 ? 'var(--accent)' : 'var(--line-2)', zIndex: 0,
                }} />
              )}
              <div style={{
                width: 22, height: 22, borderRadius: '50%', margin: '0 auto 6px',
                background: step >= s.num ? 'var(--accent)' : 'var(--line-2)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: 'white', fontSize: 11, fontWeight: 700, position: 'relative', zIndex: 1,
                transition: 'all 0.15s',
              }}>
                {s.num}
              </div>
              <p style={{ fontSize: 11, fontWeight: 600, color: step >= s.num ? 'var(--accent)' : 'var(--ink-2)' }}>
                {s.label}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="extend-rental-body">
        {/* Item Info - Fixed horizontal alignment */}
        <div style={{
          display: 'flex', gap: 12, marginBottom: 20,
          padding: 12, background: 'var(--accent-softer)', border: '1px solid var(--accent-line)',
          borderRadius: 'var(--radius-md)', alignItems: 'center',
        }}>
          <img src={item.image} alt={item.title}
            style={{ width: 60, height: 60, borderRadius: 10, objectFit: 'cover', flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--ink-1)' }}>{item.title}</h3>
            <p style={{ fontSize: 12, color: 'var(--ink-3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>Current rental ends: {formatDateInput(originalEndDate)}</p>
          </div>
          <span style={{
            padding: '4px 10px', borderRadius: 20, fontSize: 11, fontWeight: 700,
            background: 'var(--accent-soft)', color: 'var(--accent)',
            flexShrink: 0, whiteSpace: 'nowrap',
          }}>Active</span>
        </div>

        {/* Step 1: Select Dates */}
        {step === 1 && (
          <div>
            <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 16 }}>Select Extension Dates</h3>

            <div className="extend-rental-date-fields">
              <label className="extend-rental-date-field">
                <span>Start date</span>
                <input
                  type="date"
                  value={startDate}
                  min={originalEndDate}
                  onFocus={() => {
                    setSelecting('start');
                    if (startDate) setCalendarMonth(fromDateInput(startDate));
                  }}
                  onChange={event => handleDateInputChange('start', event.target.value)}
                  aria-label="Extension start date"
                />
              </label>
              <label className="extend-rental-date-field">
                <span>End date</span>
                <input
                  type="date"
                  value={endDate}
                  min={startDate ? toDateInput(new Date(fromDateInput(startDate).getTime() + 86400000)) : originalEndDate}
                  onFocus={() => {
                    setSelecting('end');
                    if (endDate) setCalendarMonth(fromDateInput(endDate));
                  }}
                  onChange={event => handleDateInputChange('end', event.target.value)}
                  aria-label="Extension end date"
                />
              </label>
            </div>

            <button
              type="button"
              className="extend-rental-open-calendar"
              onClick={() => setShowCalendar(value => !value)}
              aria-expanded={showCalendar}
            >
              <Calendar size={15} /> {showCalendar ? 'Close calendar' : `Choose ${selecting} date on calendar`}
            </button>

            {showCalendar && (
              <div className="extend-rental-calendar-panel">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                  <button
                    className="extend-rental-calendar-close"
                    onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1))}
                    aria-label="Previous month"
                    disabled={calendarMonth.getFullYear() < fromDateInput(originalEndDate)?.getFullYear()
                      || (calendarMonth.getFullYear() === fromDateInput(originalEndDate)?.getFullYear()
                        && calendarMonth.getMonth() <= fromDateInput(originalEndDate)?.getMonth())}
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <h4 style={{ fontSize: 16, fontWeight: 700 }}>
                    {calendarMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                  </h4>
                  <button
                    className="extend-rental-calendar-close"
                    onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1))}
                    aria-label="Next month"
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4, marginBottom: 8 }}>
                  {['Su','Mo','Tu','We','Th','Fr','Sa'].map(d => (
                    <div key={d} style={{ textAlign: 'center', fontSize: 11, fontWeight: 600, color: 'var(--ink-4)', padding: '8px 0' }}>{d}</div>
                  ))}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4 }}>
                  {renderCalendar()}
                </div>
                <button className="extend-rental-calendar-done" onClick={() => setShowCalendar(false)}>Done</button>
              </div>
            )}

            {totalDays > 0 && (
              <div style={{
                padding: '16px', background: 'var(--accent-softer)', borderRadius: 'var(--radius-md)', marginBottom: 20,
              }}>
                <p style={{ fontSize: 13, color: 'var(--accent)', marginBottom: 4 }}>
                  Extension: <strong>{totalDays} day{totalDays !== 1 ? 's' : ''}</strong>
                </p>
                <p style={{ fontSize: 15, fontWeight: 700, color: 'var(--accent)' }}>
                  Additional: ₱{totalPrice}
                </p>
              </div>
            )}
            {submissionError && <p className="extend-rental-error" role="alert">{submissionError}</p>}

            <button
              className="btn-primary"
              onClick={() => setStep(2)}
              disabled={!startDate || !endDate || totalDays <= 0}
              style={{ opacity: startDate && endDate && totalDays > 0 ? 1 : 0.5 }}
            >
              Continue to Review
            </button>
          </div>
        )}

        {/* Step 2: Review */}
        {step === 2 && (
          <div>
            <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 16 }}>Review Extension</h3>

            <div style={{ background: 'var(--accent-softer)', border: '1px solid var(--accent-line)', borderRadius: 'var(--radius-md)', padding: 16, marginBottom: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
                <span style={{ color: 'var(--ink-3)' }}>{totalDays} day{totalDays !== 1 ? 's' : ''} extension</span>
                <span style={{ fontWeight: 600 }}>₱{totalPrice}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
                <span style={{ color: 'var(--ink-3)' }}>{paymentMethod === 'cod' ? 'Delivery fee' : 'Service fee (10%)'}</span>
                <span style={{ fontWeight: 600 }}>₱{paymentDetails.serviceFee.toFixed(2)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
                <span style={{ color: 'var(--ink-3)' }}>{paymentMethod === 'cod' ? 'Damage insurance (5%)' : 'Tax (8%)'}</span>
                <span style={{ fontWeight: 600 }}>₱{paymentDetails.tax.toFixed(2)}</span>
              </div>
              <hr style={{ borderColor: 'var(--line-2)', margin: '12px 0' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 16, fontWeight: 700 }}>Total</span>
                <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--accent)' }}>
                  ₱{paymentDetails.total.toFixed(2)}
                </span>
              </div>
            </div>

            <div style={{ background: 'var(--accent-softer)', border: '1px solid var(--accent-line)', borderRadius: 10, padding: 12, marginBottom: 20 }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                <AlertCircle size={18} color="var(--accent)" style={{ flexShrink: 0, marginTop: 1 }} />
                <div>
                  <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent)', marginBottom: 4 }}>
                    Rentify staff approval required
                  </p>
                  <p style={{ fontSize: 12, color: 'var(--ink-3)' }}>
                    This extension request will be sent to Rentify staff for approval. Your rental continues until a decision is made.
                  </p>
                </div>
              </div>
            </div>

            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer', marginBottom: 20 }}>
              <input
                type="checkbox"
                checked={agreed}
                onChange={e => setAgreed(e.target.checked)}
                style={{ width: 20, height: 20, accentColor: 'var(--accent)', marginTop: 2 }}
              />
              <span style={{ fontSize: 13, color: 'var(--ink-2)', lineHeight: 1.5 }}>
                I agree to the{' '}
                <button
                  type="button"
                  onClick={() => setTermsModalOpen(true)}
                  style={{ color: 'var(--accent)', textDecoration: 'underline', background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontSize: 13 }}
                >
                  Rental Extension Terms
                </button>
                . Payment will be requested only if the extension is approved.
              </span>
            </label>

            <div style={{ display: 'flex', gap: 12 }}>
              <button className="btn-outline" onClick={() => setStep(1)} style={{ flex: 1 }}>Back</button>
              <button className="btn-primary" onClick={() => setStep(3)} disabled={!agreed} style={{ flex: 1, opacity: agreed ? 1 : 0.5 }}>
                Continue to Payment
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Payment */}
        {step === 3 && (
          <div>
            <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 16 }}>Payment Method</h3>

            {PAYMENT_METHODS.map(method => {
              const icon = method.icon === 'truck'
                ? <Truck size={20} />
                : method.icon === 'wallet'
                  ? <Wallet size={20} />
                  : <Smartphone size={20} />;
              return (
                <button
                  key={method.id}
                  onClick={() => setPaymentMethod(method.id)}
                  style={{
                    width: '100%', display: 'flex', alignItems: 'center', gap: 12,
                    padding: '16px', borderRadius: 12, marginBottom: 12,
                    border: `2px solid ${paymentMethod === method.id ? 'var(--accent)' : 'var(--line-1)'}`,
                    background: paymentMethod === method.id ? 'var(--accent-softer)' : 'var(--surface)',
                    cursor: 'pointer', textAlign: 'left',
                    transition: 'all 0.15s',
                  }}
                  onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--accent-line)'; }}
                  onMouseLeave={e => { e.currentTarget.style.borderColor = ''; }}
                >
                  <div style={{
                    width: 44, height: 44, borderRadius: 12,
                    border: `2px solid ${paymentMethod === method.id ? 'var(--accent)' : 'var(--ink-2)'}`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: paymentMethod === method.id ? 'var(--accent-soft)' : 'var(--surface-2)',
                    color: paymentMethod === method.id ? 'var(--accent)' : 'var(--ink-3)',
                    flexShrink: 0,
                  }}>
                    {icon}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink-1)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {method.label}
                    </p>
                    <p style={{ fontSize: 12, color: 'var(--ink-3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {method.desc}
                    </p>
                  </div>
                  {paymentMethod === method.id && (
                    <CheckCircle size={22} color="var(--accent)" />
                  )}
                </button>
              );
            })}

            <div style={{ background: 'var(--accent-softer)', border: '1px solid var(--accent-line)', borderRadius: 12, padding: 16, marginBottom: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ color: 'var(--ink-3)' }}>Extension ({totalDays} days)</span>
                <span style={{ fontWeight: 600 }}>₱{paymentDetails.subtotal}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ color: 'var(--ink-3)' }}>
                  {paymentMethod === 'cod' ? 'Delivery fee' : 'Service fee (10%)'}
                </span>
                <span style={{ fontWeight: 600 }}>₱{paymentDetails.serviceFee.toFixed(2)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ color: 'var(--ink-3)' }}>
                  {paymentMethod === 'cod' ? 'Damage insurance (5%)' : 'Tax (8%)'}
                </span>
                <span style={{ fontWeight: 600 }}>₱{paymentDetails.tax.toFixed(2)}</span>
              </div>
              <hr style={{ borderColor: 'var(--line-2)', margin: '12px 0' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 16, fontWeight: 700 }}>Additional amount if approved</span>
                <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--accent)' }}>
                  ₱{paymentDetails.total.toFixed(2)}
                </span>
              </div>
            </div>

            {submissionError && <p className="extend-rental-error" role="alert">{submissionError}</p>}
            <button
              className="btn-primary"
              onClick={handleExtend}
              disabled={processing}
              style={{ width: '100%' }}
            >
              {processing ? (
                <> <Loader2 size={18} style={{ animation: 'spin 1s linear infinite' }} /> Processing...</>
              ) : (
                `Submit Extension Request · ₱${paymentDetails.total.toFixed(2)}`
              )}
            </button>
            <p className="extend-rental-payment-note">No payment is collected before admin approval.</p>

            <style>{`
              @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
            `}</style>
          </div>
        )}

      </div>
    </RentifyModal>

    {termsModalOpen && (
      <RentifyModal
        title="Rental Extension Terms"
        subtitle="Please read before agreeing"
        icon={CheckCircle}
        onClose={() => setTermsModalOpen(false)}
        closeLabel="Close terms"
        maxWidth="420px"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13, color: 'var(--ink-2)', lineHeight: 1.55 }}>
          <p><strong>1. Approval required.</strong> Extensions are subject to Rentify staff and owner approval. No charge is made until the extension is approved.</p>
          <p><strong>2. Dates.</strong> Your original pickup and return dates remain in effect until the extension is approved. The new return date is added only on approval.</p>
          <p><strong>3. Rate lock.</strong> The rate you see is applied for the extension period. It is not charged to you until approval.</p>
          <p><strong>4. Conditions.</strong> The item must be returned in the same condition described at the original booking. Damage beyond normal wear is billed separately.</p>
          <p><strong>5. Cancellation.</strong> You may withdraw your extension request any time before approval at no cost.</p>
        </div>
        <button
          className="btn-primary"
          style={{ width: '100%', marginTop: 18 }}
          onClick={() => { setAgreed(true); setTermsModalOpen(false); }}
        >
          Agree to Terms
        </button>
      </RentifyModal>
    )}
    </>
  );
}

ExtendRental.propTypes = {
  rentalId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  onClose: PropTypes.func,
}