import { useState, Fragment, useEffect } from 'react';
import { Clock, CheckCircle, XCircle, CalendarDays, RefreshCw, FileText, Eye, AlertCircle, Check, Star, ShieldCheck, Barcode, Copy } from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../../contexts/AppContext';
import { apiFetch } from '../../lib/api';
import { getApiErrorMessage } from '../../lib/apiErrors';
import { getCustomerExtensionRequests } from '../../lib/extensionRequests';
import BackButton from '../../components/BackButton';
import RentifyModal from '../../components/RentifyModal';
import { RENTAL_STATUS_STEPS } from '../../data/mockData';
import ExtendRental from './ExtendRental';
import './MyRentals.css';

const tabs = [
  { id: 'submitted', label: 'Submitted', icon: AlertCircle },
  { id: 'under_review', label: 'Under Review', icon: Eye },
  { id: 'ready', label: 'Approved', icon: CheckCircle },
  { id: 'active', label: 'Active', icon: Clock },
  { id: 'completed', label: 'Completed', icon: Check },
  { id: 'cancelled', label: 'Cancelled', icon: XCircle },
];

const formatExtensionDate = value => {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

const formatHistoryTimestamp = value => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
};

const formatHistoryStepLabel = status => {
  const key = String(status || '').toLowerCase();
  if (key === 'submitted') return 'Submitted (Setup completed)';
  if (key === 'under_review') return 'Under Review';
  if (key === 'ready' || key === 'approved') return 'Approved';
  if (key === 'active') return 'Active';
  if (key === 'completed') return 'Completed';
  if (key === 'rejected') return 'Rejected by Staff';
  if (key === 'cancelled') return 'Cancelled';
  return key.replace(/_/g, ' ');
};

const getRentalProcessHistory = rental => {
  if (Array.isArray(rental?.statusHistory) && rental.statusHistory.length > 0) {
    return rental.statusHistory;
  }
  if (rental?.createdAt) {
    return [{ newStatus: rental.status || 'submitted', changedAt: rental.createdAt }];
  }
  return [];
};

export default function MyRentals() {
  const navigate = useNavigate();
  const location = useLocation();
  const { rentals, items, updateRental, refreshItems, refreshRentals, user, addNotification } = useApp();
  const [activeTab, setActiveTab] = useState(location.state?.activeRentalTab || 'active');
  const [confirmCancel, setConfirmCancel] = useState(null);
  const [cancellationReason, setCancellationReason] = useState('');
  const [cancelError, setCancelError] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [receiptRental, setReceiptRental] = useState(null);
  const [receiptCopied, setReceiptCopied] = useState(false);
  const [statusModalRental, setStatusModalRental] = useState(null);
  const [statusHistory, setStatusHistory] = useState([]);
  const [statusHistoryLoading, setStatusHistoryLoading] = useState(false);
  const [extendRentalId, setExtendRentalId] = useState(null);
  const [reviewModalRental, setReviewModalRental] = useState(null);
  const [reviewRating, setReviewRating] = useState(0);
  const [reviewMessage, setReviewMessage] = useState('');
  const [rentalReviews, setRentalReviews] = useState([]);
  const [reviewLoadError, setReviewLoadError] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [refundRequests, setRefundRequests] = useState([]);
  const [refundRequestsLoading, setRefundRequestsLoading] = useState(true);
  const [refundRequestsLoadError, setRefundRequestsLoadError] = useState('');
  const [refundModal, setRefundModal] = useState(null);
  const [refundReason, setRefundReason] = useState('');
  const [refundPhone, setRefundPhone] = useState('');
  const [refundError, setRefundError] = useState('');
  const [submittingRefund, setSubmittingRefund] = useState(false);
  const [extensionRequests, setExtensionRequests] = useState([]);
  const [extensionRequestsLoadError, setExtensionRequestsLoadError] = useState('');
  const visibleRentals = activeTab === 'submitted'
    ? [
      ...rentals.filter(rental => rental.status === activeTab),
      ...extensionRequests
        .filter(request => request.status === 'pending' || request.status === 'rejected')
        .map(request => {
          const originalRental = rentals.find(rental => String(rental.id) === String(request.rentalId));
          return {
            ...originalRental,
            id: `extension-${request.id}`,
            originalRentalId: request.rentalId,
            item: request.productName,
            image: originalRental?.image,
            startDate: request.requestedStartDate,
            endDate: request.requestedEndDate,
            total: request.additionalAmount,
            status: 'submitted',
            isExtensionRequest: true,
            extensionRequest: request,
          };
        }),
    ]
    : rentals.filter(rental => rental.status === activeTab);

  useEffect(() => {
    let active = true;
    if (!statusModalRental?.id || statusModalRental.isExtensionRequest) {
      setStatusHistory([]);
      return () => { active = false; };
    }
    setStatusHistoryLoading(true);
    apiFetch(`/api/rentals/${encodeURIComponent(statusModalRental.id)}/status-history`)
      .then(async res => (res.ok ? res.json() : []))
      .then(rows => {
        if (active) setStatusHistory(Array.isArray(rows) ? rows : []);
      })
      .catch(() => {
        if (active) setStatusHistory([]);
      })
      .finally(() => {
        if (active) setStatusHistoryLoading(false);
      });
    return () => { active = false; };
  }, [statusModalRental?.id, statusModalRental?.isExtensionRequest]);

  useEffect(() => {
    if (location.state?.activeRentalTab) setActiveTab(location.state.activeRentalTab);
  }, [location.state?.activeRentalTab]);

  useEffect(() => {
    let active = true;
    if (!user?.id) {
      setRentalReviews([]);
      return () => { active = false; };
    }

    setReviewLoadError('');
    apiFetch(`/api/rentals/reviews?customerId=${encodeURIComponent(user.id)}`)
      .then(async response => {
        if (!response.ok) {
          throw new Error(await getApiErrorMessage(response, 'Unable to load your rental reviews.'));
        }
        return response.json();
      })
      .then(reviews => {
        if (!Array.isArray(reviews)) throw new Error('Saved review data is invalid.');
        if (active) setRentalReviews(reviews);
      })
      .catch(error => {
        if (active) setReviewLoadError(error.message || 'Unable to load your rental reviews.');
      });

    return () => { active = false; };
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) {
      setExtensionRequests([]);
      setExtensionRequestsLoadError('');
      return;
    }

    const refreshRequests = () => {
      try {
        const requests = getCustomerExtensionRequests(user.id);
        setExtensionRequests(previous => {
          const sameRequests = previous.length === requests.length && previous.every((request, index) =>
            request.id === requests[index].id && request.status === requests[index].status
          );
          return sameRequests ? previous : requests;
        });
        setExtensionRequestsLoadError('');
        requests.forEach(request => {
          const originalRental = rentals.find(rental => String(rental.id) === String(request.rentalId));
          if (request.status === 'approved') {
            const approvedEndDate = new Date(`${request.requestedEndDate}T00:00:00`);
            if (originalRental && (
              originalRental.extensionStatus !== 'approved' ||
              originalRental.endDate !== approvedEndDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
            )) {
              updateRental(request.rentalId, {
                status: 'active',
                endDate: approvedEndDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
                extendedEndDate: request.requestedEndDate,
                extensionStatus: 'approved',
                extensionPending: false,
                extended: true,
              });
              addNotification({
                type: 'extension_approved',
                title: request.customerNotification?.title || 'Extension Approved',
                message: request.customerNotification?.message || `Your extension for ${request.productName} was approved.`,
              });
            }
          } else if (request.status === 'rejected' && originalRental && originalRental.extensionStatus !== 'rejected') {
            updateRental(request.rentalId, { extensionStatus: 'rejected', extensionPending: false });
            addNotification({
              type: 'extension_rejected',
              title: request.customerNotification?.title || 'Extension Rejected',
              message: request.customerNotification?.message || `Your extension for ${request.productName} was rejected.`,
            });
          }
        });
      } catch (error) {
        setExtensionRequestsLoadError(error.message || 'Unable to load extension requests.');
      }
    };

    refreshRequests();
    window.addEventListener('rentify:extension-requests-updated', refreshRequests);
    window.addEventListener('storage', refreshRequests);
    return () => {
      window.removeEventListener('rentify:extension-requests-updated', refreshRequests);
      window.removeEventListener('storage', refreshRequests);
    };
  }, [user?.id, rentals, updateRental, addNotification]);

  useEffect(() => {
    let active = true;
    setRefundRequests([]);
    setRefundRequestsLoadError('');
    if (!user?.id) {
      setRefundRequestsLoading(false);
      return () => { active = false; };
    }

    setRefundRequestsLoading(true);
    setRefundRequestsLoadError('');
    apiFetch(`/api/rentals/refund-requests?customerId=${encodeURIComponent(user.id)}`)
      .then(async response => {
        if (!response.ok) {
          throw new Error(await getApiErrorMessage(response, 'Unable to load your refund requests.'));
        }
        return response.json();
      })
      .then(requests => {
        if (!Array.isArray(requests)) throw new Error('Saved refund request data is invalid.');
        if (active) setRefundRequests(requests);
      })
      .catch(error => {
        if (active) setRefundRequestsLoadError(error.message || 'Unable to load your refund requests.');
      })
      .finally(() => {
        if (active) setRefundRequestsLoading(false);
      });

    return () => { active = false; };
  }, [user?.id]);

  const openReviewModal = rental => {
    setReviewModalRental(rental);
    setReviewRating(0);
    setReviewMessage('');
    setReviewError('');
  };

  const closeReviewModal = () => {
    if (submittingReview) return;
    setReviewModalRental(null);
    setReviewError('');
  };

  const submitReview = async event => {
    event.preventDefault();
    if (!reviewModalRental) return;
    if (reviewRating < 1 || reviewRating > 5) {
      setReviewError('Select a star rating before submitting.');
      return;
    }
    if (!user?.id) {
      setReviewError('Sign in before submitting a review.');
      return;
    }
    if (reviewModalRental.rated || reviewModalRental.review || rentalReviews.some(review =>
      String(review.rentalId) === String(reviewModalRental.id)
    )) {
      setReviewError('A review has already been submitted for this rental.');
      return;
    }

    setSubmittingReview(true);
    setReviewError('');
    try {
      const response = await apiFetch('/api/rentals/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rentalId: reviewModalRental.id,
          customerId: user.id,
          rating: reviewRating,
          message: reviewMessage.trim(),
        }),
      });
      if (!response.ok) {
        throw new Error(await getApiErrorMessage(response, 'Unable to submit your review.'));
      }

      const savedReview = await response.json();
      setRentalReviews(previous => [...previous, savedReview]);
      updateRental(reviewModalRental.id, { rated: true });
      addNotification({
        type: 'review_submitted',
        title: 'Review Submitted',
        message: `Your rating for ${reviewModalRental.item} has been saved.`,
      });
      setReviewModalRental(null);
    } catch (error) {
      setReviewError(error.message || 'Unable to submit your review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const openRefundModal = (rental, request = null) => {
    setRefundModal({ rental, request });
    setRefundReason('');
    setRefundPhone(String(user?.phone || ''));
    setRefundError('');
  };

  const closeRefundModal = () => {
    if (submittingRefund) return;
    setRefundModal(null);
    setRefundError('');
  };

  const submitRefundRequest = async event => {
    event.preventDefault();
    if (!refundModal || refundModal.rental.status !== 'cancelled') {
      setRefundError('Refund requests are available only for cancelled rentals.');
      return;
    }
    if (!user?.id) {
      setRefundError('Sign in before submitting a refund request.');
      return;
    }
    if (!refundReason.trim()) {
      setRefundError('Enter a reason for your refund request.');
      return;
    }
    if (!refundPhone.trim()) {
      setRefundError('Enter a phone number where the admin team can reach you.');
      return;
    }
    if (refundRequests.some(request => String(request.rentalId) === String(refundModal.rental.id))) {
      setRefundError('A refund request has already been submitted for this rental.');
      return;
    }

    setSubmittingRefund(true);
    setRefundError('');
    try {
      const response = await apiFetch('/api/rentals/refund-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rentalId: refundModal.rental.id,
          customerId: user.id,
          customerName: user.name || user.fullName || '',
          customerEmail: user.email || '',
          productName: refundModal.rental.item,
          amount: refundModal.rental.total,
          reason: refundReason.trim(),
          phoneNumber: refundPhone.trim(),
        }),
      });
      if (!response.ok) {
        throw new Error(await getApiErrorMessage(response, 'Unable to submit your refund request.'));
      }

      const savedRequest = await response.json();
      setRefundRequests(previous => [...previous, savedRequest]);
      setRefundModal({ rental: refundModal.rental, request: savedRequest });
      addNotification({
        type: 'refund_request_submitted',
        title: 'Refund Request Submitted',
        message: `Your request for ${refundModal.rental.item} is pending admin review.`,
      });
    } catch (error) {
      setRefundError(error.message || 'Unable to submit your refund request.');
    } finally {
      setSubmittingRefund(false);
    }
  };

  // Helper to get step index for a rental status
  const getStepIndex = (status) => {
    const stepMap = {
      submitted: 0,
      under_review: 1,
      ready: 2,
      active: 3,
      completed: 4,
      cancelled: -1,
    };
    return stepMap[status] ?? 0;
  };

  const getItemId = (rental) => {
    if (rental.itemId) return rental.itemId;
    const match = items.find(i => i.title.toLowerCase() === (rental.item || '').toLowerCase());
    return match ? match.id : null;
  };

  const cancelRental = async (rental, requestRefundAfter = false) => {
    setCancelError('');
    setCancelling(true);
    try {
      const response = await apiFetch(`/api/rentals/${rental.id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: cancellationReason.trim() || null }),
      });
      if (!response.ok) {
        throw new Error(await getApiErrorMessage(response, 'Failed to cancel rental.'));
      }
      const updatedRental = await response.json();
      const cancelledAt = updatedRental.cancelledAt || new Date().toISOString();
      const nextHistory = [
        ...(Array.isArray(rental.statusHistory) ? rental.statusHistory : []),
        {
          oldStatus: rental.status,
          newStatus: 'cancelled',
          changedAt: cancelledAt,
        },
      ];
      // Update local state with the backend response
      const nextRentalState = {
        status: 'cancelled',
        cancelledAt,
        cancellationReason: cancellationReason.trim() || null,
        statusHistory: nextHistory,
        ...updatedRental,
      };
      updateRental(rental.id, nextRentalState);
      refreshItems?.();
      refreshRentals?.();
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel('rentify_listings_sync');
        ch.postMessage('updated');
        ch.close();
      }
      setConfirmCancel(null);
      setCancellationReason('');
      setCancelError('');
      setActiveTab('cancelled');
      addNotification({
        type: 'rental_cancelled',
        title: 'Rental Cancelled',
        message: `Your rental for ${rental.item} has been cancelled.`,
      });
      if (requestRefundAfter) {
        openRefundModal({ ...rental, ...nextRentalState });
      }
    } catch (err) {
      setCancelError(err.message || 'Failed to cancel rental.');
    } finally {
      setCancelling(false);
    }
  };

  const formatCancellationDate = (value) => {
    if (!value) return 'Not recorded';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'Not recorded';
    return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  };

  const dismissCancelConfirmation = () => {
    setConfirmCancel(null);
    setCancellationReason('');
  };

  const daysBetween = (rental) => {
    if (rental.dayCount) return rental.dayCount;
    const itemId = getItemId(rental);
    const item = itemId != null ? items.find(i => i.id === itemId) : null;
    if (!item || !rental._start || !rental._end) return null;
    return Math.max(1, Math.round((new Date(rental._end) - new Date(rental._start)) / 86400000));
  };

  const receiptDayCount = receiptRental ? daysBetween(receiptRental) : null;
  const receiptUnitPrice = receiptDayCount && receiptRental ? (receiptRental.total / receiptDayCount) : null;
  const receiptTracking = receiptRental?.trackingNumber || (receiptRental ? `BK-${receiptRental.id}` : null);
  const receiptQrValue = receiptRental
    ? `RENTIFY VERIFY\n${receiptRental.item}\nREF: ${receiptTracking}`
    : null;
  const copyReceiptTracking = async () => {
    if (!receiptTracking) return;
    try {
      await navigator.clipboard.writeText(receiptTracking);
      setReceiptCopied(true);
      setTimeout(() => setReceiptCopied(false), 2000);
    } catch {
      // Clipboard unavailable — the number is still visible for manual entry.
    }
  };

  const reviewRecord = reviewModalRental
    ? rentalReviews.find(review => String(review.rentalId) === String(reviewModalRental.id)) || reviewModalRental.review || null
    : null;
  const isReviewReadOnly = Boolean(reviewModalRental && (reviewModalRental.rated || reviewRecord));
  const refundModalRequest = refundModal
    ? refundModal.request || refundRequests.find(request => String(request.rentalId) === String(refundModal.rental.id)) || null
    : null;

  return (
    <div className="page my-rentals-page">
      <header className="home-section my-rentals-header">
        <div className="search-title-row my-rentals-title-row">
          <BackButton label="Back to previous page" />
          <h1>My Rentals</h1>
        </div>
      </header>

      <section className="home-section my-rentals-panel" aria-label="My Rentals">
        {/* Tabs */}
        <section className="home-section my-rentals-categories-panel" aria-label="Rental status categories">
          <div className="my-rental-tabs">
            <div className="my-rental-tab-list" role="group" aria-label="Rental statuses">
              {tabs.map(tab => {
                const Icon = tab.icon;
                const count = rentals.filter(rental => rental.status === tab.id).length
                  + (tab.id === 'submitted'
                    ? extensionRequests.filter(request => request.status === 'pending' || request.status === 'rejected').length
                    : 0);
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    className={`my-rental-tab${isActive ? ' is-active' : ''}`}
                    onClick={() => setActiveTab(tab.id)}
                    aria-pressed={isActive}
                  >
                    <Icon aria-hidden="true" />
                    <span>{tab.label}</span>
                    {count > 0 && (
                      <span className={`my-rental-tab-count${isActive ? ' is-active' : ''}`}>{count}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Content */}
        <section className="home-section my-rentals-listings-panel" aria-label="Rental listings">
          <div className="my-rentals-content">
            {reviewLoadError && <p className="my-rental-review-error" role="alert">{reviewLoadError}</p>}
            {refundRequestsLoadError && <p className="my-rental-review-error" role="alert">{refundRequestsLoadError}</p>}
            {extensionRequestsLoadError && <p className="my-rental-review-error" role="alert">{extensionRequestsLoadError}</p>}
            {visibleRentals.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px 20px' }}>
                <div style={{ fontSize: 56, marginBottom: 12 }}>
                  {activeTab === 'cancelled' ? '🚫' : activeTab === 'completed' ? '✅' : activeTab === 'submitted' ? '📝' : activeTab === 'under_review' ? '🔍' : activeTab === 'ready' ? '⏳' : '📦'}
                </div>
                <p style={{ color: 'var(--ink-1)', fontWeight: 700, fontSize: 16, marginBottom: 6 }}>No {activeTab === 'ready' ? 'approved' : activeTab} rentals</p>
                <p style={{ color: 'var(--ink-4)', fontSize: 13, lineHeight: 1.6, maxWidth: 260, margin: '0 auto 20px' }}>
                  {activeTab === 'submitted' ? 'Your rental requests awaiting initial review will appear here'
                  : activeTab === 'under_review' ? 'Rentals being verified by our team will appear here'
                  : activeTab === 'ready' ? 'Approved rentals will appear here'
                  : activeTab === 'active' || activeTab === 'upcoming' ? 'Browse items to make your first rental'
                  : 'Your completed rentals will appear here'}
                </p>
                {(activeTab === 'active' || activeTab === 'upcoming' || activeTab === 'submitted' || activeTab === 'under_review' || activeTab === 'ready') && (
                  <button onClick={() => navigate('/')} className="btn-outline" style={{ width: 'auto', padding: '12px 28px' }}>
                    Browse Items
                  </button>
                )}
              </div>
            ) : (
              visibleRentals.map(rental => {
                const stepIndex = getStepIndex(rental.status);
                const isCancelled = rental.status === 'cancelled';
                const isRejected = isCancelled && Boolean(
                  rental.isRejected || String(rental.cancellationReason || '').toLowerCase().startsWith('rejected')
                );
                const processHistory = getRentalProcessHistory(rental);
                const hasReview = Boolean(rental.rated || rental.review || rentalReviews.some(review => String(review.rentalId) === String(rental.id)));
                const extensionRequest = rental.isExtensionRequest
                  ? rental.extensionRequest
                  : extensionRequests.find(request => String(request.rentalId) === String(rental.id));
                const refundRequest = isCancelled
                  ? refundRequests.find(request => String(request.rentalId) === String(rental.id))
                  : null;

                return (
                  <article key={rental.id} className={`my-rental-card${isCancelled ? ' is-cancelled' : ''}`}>
                    <div className="my-rental-product">
                      <img src={rental.image} alt={rental.item}
                        className="my-rental-image" />
                      <div className="my-rental-product-info">
                        <h2 className="my-rental-product-title">{rental.item}</h2>
                        {rental.isExtensionRequest && (
                          <p className="my-rental-extension-label">
                            Extension request · Rental #{rental.originalRentalId}
                          </p>
                        )}
                        {!rental.isExtensionRequest && rental.extensionStatus && (
                          <p className={`my-rental-extension-label${rental.extensionStatus === 'rejected' ? ' is-rejected' : ''}`}>
                            Extension {rental.extensionStatus === 'pending' ? 'pending approval' : rental.extensionStatus}
                          </p>
                        )}
                        <div className="my-rental-dates">
                          <CalendarDays size={15} aria-hidden="true" />
                          <span>{rental.isExtensionRequest
                            ? `${formatExtensionDate(rental.startDate)} → ${formatExtensionDate(rental.endDate)}`
                            : `${rental.startDate} → ${rental.endDate}`}</span>
                        </div>
                        <p className="my-rental-total">₱{rental.total}</p>
                      </div>
                    </div>

                    <div className="my-rental-process">
                      {rental.isExtensionRequest ? (
                        <div className={`my-rental-extension-status my-rental-extension-status--${rental.extensionRequest.status}`}>
                          <strong>{rental.extensionRequest.status === 'pending' ? 'Pending Approval' : 'Extension Rejected'}</strong>
                          <span>{rental.extensionRequest.status === 'pending'
                            ? `Original rental #${rental.originalRentalId} remains unchanged until approval.`
                            : `Original rental dates retained: ${formatExtensionDate(rental.extensionRequest.originalStartDate)} → ${formatExtensionDate(rental.extensionRequest.originalEndDate)}.`}</span>
                        </div>
                      ) : isCancelled ? (
                        <>
                          <div className="my-rental-cancelled-status" role="status">
                            <span className="my-rental-cancelled-badge">
                              <XCircle size={15} aria-hidden="true" />
                              {isRejected ? 'Rejected by Staff' : 'Cancelled'}
                            </span>
                            <span className="my-rental-terminal-state">
                              {isRejected ? 'Request Rejected' : 'Terminal State'}
                            </span>
                          </div>
                          {isRejected && (
                            <div className="my-rental-rejection-banner" role="alert">
                              <strong>Your rental request was rejected by staff.</strong>
                              <span>
                                {rental.cancellationReason || 'You can request a refund or leave a review below.'}
                              </span>
                            </div>
                          )}
                          <section className="my-rental-cancellation-details" aria-label="Cancellation details">
                            <h3>Rental Details</h3>
                            <dl>
                              <div>
                                <dt>Cancellation date</dt>
                                <dd>{formatCancellationDate(rental.cancelledAt)}</dd>
                              </div>
                              <div>
                                <dt>Reason</dt>
                                <dd>{rental.cancellationReason || 'Not provided'}</dd>
                              </div>
                              <div>
                                <dt>Rental period</dt>
                                <dd>{rental.startDate} → {rental.endDate}</dd>
                              </div>
                              <div>
                                <dt>Total charged</dt>
                                <dd>₱{rental.total}</dd>
                              </div>
                              {refundRequest && (
                                <div>
                                  <dt>Refund request</dt>
                                  <dd>
                                    <span className={`my-rental-refund-status my-rental-refund-status--${refundRequest.status}`}>
                                      {refundRequest.status.charAt(0).toUpperCase() + refundRequest.status.slice(1)}
                                    </span>
                                  </dd>
                                </div>
                              )}
                            </dl>
                          </section>
                        </>
                      ) : (
                        <div className="my-rental-progress" role="group" aria-label="Rental progress">
                          <div className="my-rental-progress-track" aria-hidden="true">
                            {RENTAL_STATUS_STEPS.map((step, idx) => {
                              const isDone = idx < stepIndex;
                              const isCurrent = idx === stepIndex;
                              return (
                                <Fragment key={step}>
                                  <span className={`my-rental-progress-dot${isDone ? ' is-done' : ''}${isCurrent ? ' is-current' : ''}`} />
                                  {idx < RENTAL_STATUS_STEPS.length - 1 && (
                                    <span className={`my-rental-progress-connector${isDone ? ' is-done' : ''}`} />
                                  )}
                                </Fragment>
                              );
                            })}
                          </div>
                          <div className="my-rental-progress-labels" role="list">
                            {RENTAL_STATUS_STEPS.map((step, idx) => (
                              <span
                                key={step}
                                className={`my-rental-progress-label${idx < stepIndex ? ' is-done' : ''}${idx === stepIndex ? ' is-current' : ''}`}
                                aria-current={idx === stepIndex ? 'step' : undefined}
                                role="listitem"
                              >
                                {step}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {!rental.isExtensionRequest && processHistory.length > 0 && (
                        <div className="my-rental-history" aria-label="Process history">
                          <p className="my-rental-history-title">Process History</p>
                          <ul className="my-rental-history-list">
                            {processHistory.map((entry, idx) => (
                              <li key={entry.historyId ?? `${entry.newStatus}-${idx}`} className="my-rental-history-item">
                                <span className="my-rental-history-step">{formatHistoryStepLabel(entry.newStatus)}</span>
                                <span className="my-rental-history-time">{formatHistoryTimestamp(entry.changedAt)}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className="my-rental-actions">
                        {isCancelled && (
                          <button
                            onClick={() => openRefundModal(rental, refundRequest)}
                            className="my-rental-action my-rental-action--refund"
                            disabled={refundRequestsLoading || !user?.id || Boolean(refundRequestsLoadError)}
                          >
                            {refundRequest ? <Eye size={14} /> : <FileText size={14} />}
                            {refundRequest ? 'View Refund Request' : 'Request Refund'}
                          </button>
                        )}
                        {!rental.isExtensionRequest && rental.status === 'active' && rental.canExtend && (
                          <button
                            onClick={() => setExtendRentalId(rental.id)}
                            className="my-rental-action my-rental-action--accent"
                            disabled={rental.extensionStatus === 'pending'}
                          >
                            <RefreshCw size={14} /> Extend
                          </button>
                        )}
                        {!rental.isExtensionRequest && extensionRequest && (
                          <button
                            onClick={() => setStatusModalRental({
                              ...rental,
                              isExtensionRequest: true,
                              originalRentalId: rental.id,
                              extensionRequest,
                            })}
                            className="my-rental-action my-rental-action--status"
                          >
                            <Eye size={14} /> View Extension
                          </button>
                        )}
                        {!rental.isExtensionRequest && (rental.status === 'submitted' || rental.status === 'under_review' || rental.status === 'ready' || rental.status === 'active') && getItemId(rental) != null && (
                          <button
                            onClick={() => navigate(`/item/${getItemId(rental)}`)}
                            className="my-rental-action"
                          >
                            <FileText size={14} /> Details
                          </button>
                        )}
                        {!rental.isExtensionRequest && (rental.status === 'submitted' || rental.status === 'under_review' || rental.status === 'ready' || rental.status === 'active') && (
                          <button
                            onClick={() => setStatusModalRental(rental)}
                            className="my-rental-action my-rental-action--status"
                          >
                            <Eye size={14} /> View status
                          </button>
                        )}
                        {(rental.status === 'completed' || isCancelled) && (
                          <button
                            onClick={() => openReviewModal(rental)}
                            className="my-rental-action"
                          >
                            {hasReview ? 'View Review' : 'Leave Review'}
                          </button>
                        )}
                        {rental.status === 'completed' && (
                          <button
                            onClick={() => setReceiptRental(rental)}
                            className="my-rental-action my-rental-action--accent"
                          >
                            <FileText size={14} /> Receipt
                          </button>
                        )}
                        {!rental.isExtensionRequest && (rental.status === 'submitted' || rental.status === 'under_review' || rental.status === 'ready') && (
                          <button
                            onClick={() => {
                              setCancellationReason('');
                              setConfirmCancel(rental);
                            }}
                            className={`my-rental-action my-rental-action--danger${rental.status === 'active' ? ' is-active' : ''}`}
                          >
                            <XCircle size={14} /> Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>
      </section>

      {reviewModalRental && (
        <RentifyModal
          title={isReviewReadOnly ? 'Your Review' : 'Leave a Review'}
          subtitle={reviewModalRental.item}
          icon={Star}
          onClose={closeReviewModal}
          closeLabel="Close review"
          closeDisabled={submittingReview}
          maxWidth="440px"
        >
            {isReviewReadOnly ? (
              reviewRecord ? (
                <div className="my-rental-review-display">
                  <div className="my-rental-review-stars" role="img" aria-label={`${reviewRecord.rating} out of 5 stars`}>
                    {[1, 2, 3, 4, 5].map(star => (
                      <Star
                        key={star}
                        size={28}
                        fill={star <= reviewRecord.rating ? 'var(--rating-star)' : 'none'}
                        stroke={star <= reviewRecord.rating ? 'var(--rating-star)' : 'var(--line-1)'}
                      />
                    ))}
                  </div>
                  {(reviewRecord.message || reviewRecord.text) && (
                    <p className="my-rental-review-message">{reviewRecord.message || reviewRecord.text}</p>
                  )}
                  {reviewRecord.submittedAt && (
                    <p className="my-rental-review-date">
                      Submitted {new Date(reviewRecord.submittedAt).toLocaleDateString()}
                    </p>
                  )}
                  <button type="button" className="my-rental-review-cancel" onClick={closeReviewModal}>Close</button>
                </div>
              ) : (
                <div className="my-rental-review-display">
                  <p className="my-rental-review-unavailable">
                    This rental is marked as reviewed, but its saved star rating is unavailable.
                  </p>
                  <button type="button" className="my-rental-review-cancel" onClick={closeReviewModal}>Close</button>
                </div>
              )
            ) : (
              <form onSubmit={submitReview}>
                <fieldset className="my-rental-rating-field">
                  <legend>Star rating <span>(required)</span></legend>
                  <div className="my-rental-review-stars">
                    {[1, 2, 3, 4, 5].map(star => (
                      <button
                        key={star}
                        type="button"
                        aria-label={`Rate ${star} out of 5 stars`}
                        aria-pressed={reviewRating === star}
                        onClick={() => setReviewRating(star)}
                      >
                        <Star
                          size={32}
                          fill={star <= reviewRating ? 'var(--rating-star)' : 'none'}
                          stroke={star <= reviewRating ? 'var(--rating-star)' : 'var(--line-1)'}
                        />
                      </button>
                    ))}
                  </div>
                </fieldset>

                <label className="my-rental-review-message-field">
                  <span>Your message <span>(optional)</span></span>
                  <textarea
                    value={reviewMessage}
                    onChange={event => setReviewMessage(event.target.value)}
                    maxLength={500}
                    rows={4}
                    placeholder="Share a comment about your experience."
                  />
                </label>

                {reviewError && <p className="my-rental-review-error" role="alert">{reviewError}</p>}

                <div className="my-rental-review-actions">
                  <button type="button" className="my-rental-review-cancel" onClick={closeReviewModal} disabled={submittingReview}>
                    Cancel
                  </button>
                  <button type="submit" className="my-rental-review-submit" disabled={!reviewRating || submittingReview}>
                    {submittingReview ? 'Submitting…' : 'Submit Review'}
                  </button>
                </div>
              </form>
            )}
        </RentifyModal>
      )}

      {refundModal && (
        <RentifyModal
          title={refundModalRequest ? 'Refund Request' : 'Request a Refund'}
          subtitle={refundModal.rental.item}
          icon={FileText}
          onClose={closeRefundModal}
          closeLabel="Close refund request"
          closeDisabled={submittingRefund}
          maxWidth="480px"
        >
            {refundModalRequest ? (
              <div className="my-rental-review-display">
                <div className="my-rental-refund-status-panel">
                  <span>Status</span>
                  <strong className={`my-rental-refund-status my-rental-refund-status--${refundModalRequest.status}`}>
                    {refundModalRequest.status.charAt(0).toUpperCase() + refundModalRequest.status.slice(1)}
                  </strong>
                </div>
                <p><strong>Rental amount:</strong> ₱{refundModalRequest.amount}</p>
                <p><strong>Reason:</strong> {refundModalRequest.reason}</p>
                <p><strong>Phone number:</strong> {refundModalRequest.phoneNumber}</p>
                {refundModalRequest.description && <p className="my-rental-review-message">{refundModalRequest.description}</p>}
                {refundModalRequest.createdAt && (
                  <p className="my-rental-review-date">
                    Submitted {new Date(refundModalRequest.createdAt).toLocaleDateString()}
                  </p>
                )}
                <p className="my-rental-review-unavailable">Your request is for admin review. No refund is issued automatically.</p>
                <button type="button" className="my-rental-review-cancel" onClick={closeRefundModal}>Close</button>
              </div>
            ) : (
              <form onSubmit={submitRefundRequest}>
                <div className="my-rental-refund-summary">
                  <div><span>Product</span><strong>{refundModal.rental.item}</strong></div>
                  <div><span>Rental amount</span><strong>₱{refundModal.rental.total}</strong></div>
                </div>

                <label className="my-rental-review-message-field">
                  <span>Reason for requesting a refund</span>
                  <textarea
                    value={refundReason}
                    onChange={event => setRefundReason(event.target.value)}
                    maxLength={160}
                    rows={2}
                    required
                    placeholder="Briefly explain why you are requesting a refund."
                  />
                </label>

                <section className="my-rental-refund-contact" aria-labelledby="refund-contact-title">
                  <h3 id="refund-contact-title">Contact Information</h3>
                  <div className="my-rental-review-message-field">
                    <input
                      type="tel"
                      aria-label="Phone Number"
                      value={refundPhone}
                      onChange={event => setRefundPhone(event.target.value)}
                      maxLength={32}
                      autoComplete="tel"
                      required
                      placeholder="Enter your phone number"
                    />
                  </div>
                </section>

                {refundError && <p className="my-rental-review-error" role="alert">{refundError}</p>}

                <div className="my-rental-review-actions">
                  <button type="button" className="my-rental-review-cancel" onClick={closeRefundModal} disabled={submittingRefund}>
                    Close
                  </button>
                  <button type="submit" className="my-rental-review-submit" disabled={submittingRefund || !refundReason.trim() || !refundPhone.trim()}>
                    {submittingRefund ? 'Submitting…' : 'Submit Refund Request'}
                  </button>
                </div>
              </form>
            )}
        </RentifyModal>
      )}

      {/* Cancel confirmation */}
      {confirmCancel && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 100,
          background: 'rgba(15,23,42,0.55)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
        }} onClick={dismissCancelConfirmation}>
          <div onClick={e => e.stopPropagation()} style={{
            background: 'var(--surface)', borderRadius: 18, maxWidth: 360, width: '100%', padding: 22,
            boxShadow: 'var(--shadow-lg)', border: '1px solid var(--line-1)',
          }}>
            <div style={{ fontSize: 30, marginBottom: 8 }}>{confirmCancel.status === 'active' ? '⚠️' : '❓'}</div>
            <h3 style={{ fontSize: 16, fontWeight: 800, marginBottom: 6, color: 'var(--ink-1)' }}>
              Cancel this {confirmCancel.status} rental?
            </h3>
            <p style={{ fontSize: 13, color: 'var(--ink-3)', lineHeight: 1.6, marginBottom: 16 }}>
              "{confirmCancel.item}" ({confirmCancel.startDate} → {confirmCancel.endDate}) will be cancelled
              {confirmCancel.status === 'active' ? ' immediately and the item must be returned as scheduled.' : ' and your reservation will be released to other renters.'}
            </p>
            <label className="my-rental-cancel-reason">
              <span>Reason for cancellation <span>(optional)</span></span>
              <textarea
                value={cancellationReason}
                onChange={event => { setCancellationReason(event.target.value); setCancelError(''); }}
                maxLength={300}
                placeholder="Share a reason, if you'd like."
                rows={3}
              />
            </label>
            {cancelError && (
              <div style={{ background: 'var(--danger-soft)', border: '1px solid var(--danger-line)', borderRadius: 8, padding: '8px 12px', marginBottom: 12 }}>
                <p style={{ fontSize: 12, color: 'var(--danger)', fontWeight: 500 }}>{cancelError}</p>
              </div>
            )}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button onClick={dismissCancelConfirmation} disabled={cancelling} style={{
                flex: 1, padding: '10px', borderRadius: 10, fontSize: 13, fontWeight: 600,
                border: '1.5px solid var(--line-1)', background: 'var(--surface)', color: 'var(--ink-1)',
                transition: 'all 0.15s', opacity: cancelling ? 0.6 : 1, cursor: cancelling ? 'not-allowed' : 'pointer',
              }}
              onMouseEnter={e => { if (!cancelling) { e.currentTarget.style.borderColor = 'var(--accent-line)'; e.currentTarget.style.background = 'var(--surface-2)'; }}}
              onMouseLeave={e => { if (!cancelling) { e.currentTarget.style.borderColor = ''; e.currentTarget.style.background = ''; }}}
              >Keep rental</button>
              <button onClick={() => cancelRental(confirmCancel, false)} disabled={cancelling} style={{
                flex: 1, padding: '10px', borderRadius: 10, fontSize: 13, fontWeight: 700,
                border: 'none', background: 'var(--danger)', color: 'white',
                transition: 'all 0.15s', opacity: cancelling ? 0.7 : 1, cursor: cancelling ? 'not-allowed' : 'pointer',
              }}
              onMouseEnter={e => { if (!cancelling) { e.currentTarget.style.boxShadow = 'var(--danger-shadow)'; e.currentTarget.style.transform = 'translateY(-1px)'; }}}
              onMouseLeave={e => { if (!cancelling) { e.currentTarget.style.boxShadow = ''; e.currentTarget.style.transform = ''; }}}
              >{cancelling ? 'Cancelling...' : 'Cancel rental'}</button>
              {(confirmCancel.status === 'submitted' || confirmCancel.status === 'under_review') && (
                <button onClick={() => cancelRental(confirmCancel, true)} disabled={cancelling} style={{
                  flex: '1 1 100%', padding: '10px', borderRadius: 10, fontSize: 13, fontWeight: 700,
                  border: '1.5px solid var(--accent)', background: 'var(--accent-softer)', color: 'var(--accent)',
                  transition: 'all 0.15s', opacity: cancelling ? 0.7 : 1, cursor: cancelling ? 'not-allowed' : 'pointer',
                }}
                >{cancelling ? 'Cancelling...' : 'Cancel & Request Refund'}</button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Under review / status modal */}
      {statusModalRental && (() => {
        const stepIdx = getStepIndex(statusModalRental.status);
        const normalizedStatus = String(statusModalRental.status || '').toLowerCase();
        const isSubmitted = normalizedStatus === 'submitted';
        const extensionRequest = statusModalRental.extensionRequest;
        const isRejectedExtension = extensionRequest?.status === 'rejected';
        const statusLabel = normalizedStatus === 'completed'
          ? 'Completed'
          : normalizedStatus === 'active'
          ? 'In Use — active rental'
          : normalizedStatus === 'ready'
          ? 'Ready for pickup'
          : normalizedStatus === 'cancelled' || normalizedStatus === 'rejected'
          ? 'Cancelled'
          : isSubmitted
          ? 'Submitted — awaiting review'
          : 'Under review';
        const expectedNote = extensionRequest
          ? extensionRequest.status === 'approved' || isRejectedExtension
            ? extensionRequest.customerNotification?.message || (isRejectedExtension
              ? 'The original rental dates remain unchanged.'
              : 'Your extension has been approved.')
            : 'Your original rental continues while the admin reviews this extension request.'
          : normalizedStatus === 'completed'
          ? 'This rental has been completed. Thank you for renting with us!'
          : normalizedStatus === 'active'
          ? 'Your rental is currently active. It will automatically complete on its end date.'
          : normalizedStatus === 'ready'
          ? 'Your item is prepared and ready for pickup.'
          : normalizedStatus === 'cancelled' || normalizedStatus === 'rejected'
          ? 'This rental was cancelled.'
          : isSubmitted
          ? "Rental teams typically complete review within 1 business day. You'll be notified once it's approved."
          : 'Our team is verifying availability and preparing the item for pickup. Expect an update within 1 business day.';
        return (
          <RentifyModal
            title={extensionRequest ? 'Extension request status' : 'Rental status'}
            subtitle={extensionRequest
              ? `Request ${extensionRequest.id} · Original rental #${statusModalRental.originalRentalId}`
              : `Rental #${statusModalRental.id} · ${statusModalRental.startDate} → ${statusModalRental.endDate}`}
            icon={Eye}
            onClose={() => setStatusModalRental(null)}
            closeLabel="Close rental status"
            maxWidth="430px"
          >
                <div style={{ display: 'flex', gap: 12, marginBottom: 16 }}>
                  <img src={statusModalRental.image} alt={statusModalRental.item}
                    style={{ width: 64, height: 64, borderRadius: 10, objectFit: 'cover', flexShrink: 0 }} />
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink-1)', marginBottom: 2 }}>{statusModalRental.item}</div>
                  </div>
                </div>

                {extensionRequest && (
                  <div className="my-rental-extension-details">
                    <p><span>Requested dates</span><strong>{formatExtensionDate(extensionRequest.requestedStartDate)} → {formatExtensionDate(extensionRequest.requestedEndDate)}</strong></p>
                    <p><span>Additional amount</span><strong>₱{Number(extensionRequest.additionalAmount).toFixed(2)}</strong></p>
                    <p><span>Status</span><strong className={`my-rental-extension-status-text${isRejectedExtension ? ' is-rejected' : ''}`}>{extensionRequest.status === 'approved' ? 'Approved' : isRejectedExtension ? 'Rejected' : 'Pending Approval'}</strong></p>
                  </div>
                )}

                {/* Progress timeline */}
                <div style={{ border: '1px solid var(--accent-line)', background: 'var(--accent-softer)', borderRadius: 12, padding: '14px', marginBottom: 16 }}>
                  <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-1)', marginBottom: 12 }}>Progress timeline</p>
                  <div style={{ display: 'grid', gap: 10 }}>
                    {RENTAL_STATUS_STEPS.map((step, idx) => {
                      const done = idx < stepIdx;
                      const current = idx === stepIdx;
                      return (
                        <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div style={{
                            width: 18, height: 18, borderRadius: '50%', flexShrink: 0,
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            background: done ? 'var(--accent)' : current ? 'var(--surface)' : 'var(--surface-2)',
                            border: current ? '2px solid var(--accent)' : '1px solid var(--line-2)',
                            color: done ? 'white' : 'var(--ink-4)',
                          }}>
                            {done ? <Check size={11} /> : current ? <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--accent)', display: 'block' }} /> : null}
                          </div>
                          <span style={{ fontSize: 12, fontWeight: current ? 700 : 500, color: done ? 'var(--ink-1)' : current ? 'var(--accent)' : 'var(--ink-4)' }}>
                            {step}{current ? ' — in progress' : done ? ' — done' : ''}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Timestamped Status History */}
                {!extensionRequest && (
                  <div style={{ border: '1px solid var(--line-2)', borderRadius: 12, padding: '12px 14px', marginBottom: 16 }}>
                    <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-1)', marginBottom: 8 }}>Status history</p>
                    {statusHistoryLoading ? (
                      <p style={{ fontSize: 12, color: 'var(--ink-4)' }}>Loading history…</p>
                    ) : statusHistory.length === 0 ? (
                      <p style={{ fontSize: 12, color: 'var(--ink-4)' }}>No recorded transitions yet.</p>
                    ) : (
                      <div style={{ display: 'grid', gap: 6 }}>
                        {statusHistory.map((h, i) => (
                          <div key={h.historyId ?? i} style={{ fontSize: 11, color: 'var(--ink-3)', display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                            <span style={{ textTransform: 'capitalize' }}>
                              {h.oldStatus ? `${h.oldStatus.replace(/_/g, ' ')} → ` : ''}{String(h.newStatus || '').replace(/_/g, ' ')}
                            </span>
                            <span style={{ color: 'var(--ink-4)' }}>
                              {h.changedAt ? new Date(h.changedAt).toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div style={{
                  display: 'flex', gap: 10, alignItems: 'flex-start',
                  background: 'var(--accent-softer)', borderRadius: 12, padding: '12px 14px',
                }}>
                  <AlertCircle size={16} color="var(--accent)" style={{ flexShrink: 0, marginTop: 1 }} />
                  <div>
                    <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-1)', marginBottom: 3 }}>
                      {extensionRequest
                        ? extensionRequest.status === 'approved' ? 'Extension approved' : isRejectedExtension ? 'Extension rejected' : 'Extension request submitted'
                        : statusLabel}
                    </p>
                    <p style={{ fontSize: 12, color: 'var(--ink-3)', lineHeight: 1.5 }}>{expectedNote}</p>
                  </div>
                </div>

                <button className="my-rental-review-cancel my-rental-modal-secondary my-rental-modal-full-width" onClick={() => setStatusModalRental(null)}>
                  Got it
                </button>
          </RentifyModal>
        );
      })()}

      {/* Receipt modal */}
      {receiptRental && (
        <RentifyModal
          title="Rental receipt"
          subtitle={`Rental #${receiptRental.id} · Proof of rental`}
          icon={FileText}
          onClose={() => setReceiptRental(null)}
          closeLabel="Close receipt"
          maxWidth="430px"
        >
              <div style={{ display: 'flex', gap: 12, marginBottom: 16 }}>
                <img src={receiptRental.image} alt={receiptRental.item}
                  style={{ width: 64, height: 64, borderRadius: 10, objectFit: 'cover', flexShrink: 0 }} />
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink-1)', marginBottom: 2 }}>{receiptRental.item}</div>
                </div>
              </div>
              <div style={{ border: '1px solid var(--accent-line)', background: 'var(--accent-softer)', borderRadius: 12, padding: '12px 14px', marginBottom: 16, display: 'grid', gap: 8 }}>
                {[
                  ['Period', `${receiptRental.startDate} → ${receiptRental.endDate}`],
                  ['Status', 'Completed ✓'],
                  ['Payment', 'Paid in full'],
                ].map(([label, value]) => (
                  <div key={label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                    <span style={{ color: 'var(--ink-3)' }}>{label}</span>
                    <span style={{ fontWeight: 600, color: 'var(--ink-1)' }}>{value}</span>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13, color: 'var(--ink-3)', fontWeight: 600 }}>Total charged</span>
                <span style={{ fontSize: 22, fontWeight: 800, color: 'var(--ink-1)' }}>₱{receiptRental.total}</span>
              </div>
              {receiptUnitPrice != null && (
                <p style={{ fontSize: 11, color: 'var(--ink-4)', marginTop: 6 }}>
                  {receiptDayCount} day{receiptDayCount === 1 ? '' : 's'} × ₱{receiptUnitPrice.toFixed(2)}/day
                </p>
              )}
              <div style={{
                marginTop: 14, padding: 14,
                background: 'var(--accent-soft)', borderRadius: 12,
                border: '1px solid var(--accent-line)',
              }}>
                <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
                  <div style={{
                    background: '#ffffff', borderRadius: 10, padding: 8,
                    boxShadow: '0 1px 3px rgba(0,0,0,0.12)', flexShrink: 0,
                  }}>
                    <QRCodeCanvas value={receiptQrValue} size={110} level="M" />
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 6 }}>
                      <ShieldCheck size={15} color="var(--accent)" />
                      <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-1)' }}>Verified Rental</span>
                    </div>
                    <p style={{ fontSize: 11, color: 'var(--ink-3)', lineHeight: 1.55, marginBottom: 10 }}>
                      Scan this code or quote the reference number to staff for proof of completion.
                    </p>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <div style={{
                        display: 'inline-flex', alignItems: 'center', gap: 6,
                        background: 'var(--surface)', borderRadius: 8, padding: '6px 10px',
                        border: '1px solid var(--line-1)',
                      }}>
                        <Barcode size={13} color="var(--accent)" />
                        <span style={{
                          fontSize: 12, fontWeight: 700, color: 'var(--ink-1)',
                          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                          letterSpacing: 0.3, wordBreak: 'break-all',
                        }}>
                          {receiptTracking}
                        </span>
                      </div>
                      <button
                        onClick={copyReceiptTracking}
                        aria-label="Copy tracking number"
                        style={{
                          display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4,
                          background: 'var(--surface)', border: '1px solid var(--line-1)', borderRadius: 8,
                          padding: '6px 10px', fontSize: 11, fontWeight: 600, color: 'var(--ink-2)',
                          cursor: 'pointer',
                        }}
                      >
                        {receiptCopied ? <Check size={13} color="var(--success)" /> : <Copy size={13} />}
                        {receiptCopied ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
              <button className="my-rental-review-cancel my-rental-modal-secondary my-rental-modal-full-width" onClick={() => setReceiptRental(null)}>
                Close
              </button>
        </RentifyModal>
      )}

      {extendRentalId !== null && (
        <ExtendRental
          key={extendRentalId}
          rentalId={extendRentalId}
          onClose={() => setExtendRentalId(null)}
        />
      )}
    </div>
  );
}
