import { useEffect, useState } from 'react';
import { Check, Heart, MapPin, Share2, ShoppingCart, Star, X } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { mockItems } from '../../data/mockData';
import { useApp } from '../../contexts/AppContext';
import ShareSheet from '../../components/ShareSheet';
import BackButton from '../../components/BackButton';
import './ItemDetails.css';

export default function ItemDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toggleFavorite, isFavorited, isLoggedIn, addNotification, items, addToCart, isInCart } = useApp();
  const item = items.find(i => i.id === parseInt(id)) || mockItems.find(i => i.id === parseInt(id));
  const [selectedImage, setSelectedImage] = useState(0);
  const [showAllReviews, setShowAllReviews] = useState(false);
  const [showShareSheet, setShowShareSheet] = useState(false);
  const [showImagePreview, setShowImagePreview] = useState(false);

  useEffect(() => {
    if (!showImagePreview) return undefined;
    const handleKeyDown = event => {
      if (event.key === 'Escape') setShowImagePreview(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showImagePreview]);

  if (!item) {
    return (
      <div className="page" style={{ padding: '60px 20px', textAlign: 'center' }}>
        <p style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink-1)', marginBottom: 8 }}>Item not found</p>
        <p style={{ fontSize: 14, color: 'var(--ink-3)', marginBottom: 20 }}>This listing no longer exists.</p>
        <button className="btn-primary" onClick={() => navigate('/search')}>Back to Browse</button>
      </div>
    );
  }

  const images = item.images && item.images.length ? item.images : [item.image];
  const features = item.features || ['High quality', 'Good condition', 'Available now'];
  const reviewList = Array.isArray(item.reviews) ? item.reviews : (item.reviewList || []);
  const reviewCount = Array.isArray(item.reviews) ? item.reviews.length : (item.reviews || reviewList.length || 0);
  const isRented = Boolean(item.isRented);
  const isAvailable = item.available !== false && !isRented;
  const isItemFavorited = isFavorited(item.id);

  const addItemToCart = () => {
    if (!isLoggedIn) {
      navigate('/login');
      return;
    }
    addToCart(item);
    addNotification({ type: 'system', title: 'Added to cart', message: `${item.title} has been added to your cart` });
  };

  const reserveItem = () => {
    if (!isLoggedIn) navigate('/login');
    else navigate(`/reserve/${id}`);
  };

  return (
    <div className="page item-details-page">
      <div className="item-details-layout">
        <section className="item-details-gallery" aria-label="Product images">
          <div className="item-details-image-frame">
            <BackButton label="Back to previous page" />
            <div className="item-details-gallery-actions">
              <button
                type="button"
                className={`item-details-icon-button${isItemFavorited ? ' is-favorite' : ''}`}
                onClick={() => toggleFavorite(item.id)}
                aria-label={isItemFavorited ? 'Remove from favorites' : 'Add to favorites'}
                aria-pressed={isItemFavorited}
              >
                <Heart size={19} fill={isItemFavorited ? 'currentColor' : 'none'} />
              </button>
              <button
                type="button"
                className="item-details-icon-button"
                onClick={() => setShowShareSheet(true)}
                aria-label="Share item"
              >
                <Share2 size={18} />
              </button>
            </div>
            <button
              type="button"
              className="item-details-image-button"
              onClick={() => setShowImagePreview(true)}
              aria-label={`View larger image of ${item.title}`}
            >
              <img className="item-details-main-image" src={images[selectedImage]} alt={item.title} />
            </button>
          </div>
          {images.length > 1 && (
            <div className="item-details-thumbnails" aria-label="Choose product image">
              {images.map((image, index) => (
                <button
                  type="button"
                  key={`${image}-${index}`}
                  className={`item-details-thumbnail${selectedImage === index ? ' is-selected' : ''}`}
                  onClick={() => setSelectedImage(index)}
                  aria-label={`Show product image ${index + 1}`}
                  aria-pressed={selectedImage === index}
                >
                  <img src={image} alt="" />
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="item-details-information" aria-label="Product information">
          <header className="item-details-heading">
            <h1 className="item-details-title">{item.title}</h1>
            <div className="item-details-rating-location">
              <div className="item-details-rating">
                <Star size={16} color="var(--rating-star)" fill="var(--rating-star)" />
                <span>{item.rating}</span>
                <span className="item-details-rating-count">({reviewCount} reviews)</span>
              </div>
              <div className="item-details-location">
                <MapPin size={15} />
                <span>{item.location}</span>
              </div>
            </div>
            <div className="item-details-price">
              <strong>₱{item.price}</strong>
              <span>per day</span>
            </div>
          </header>

          <section className="item-details-section">
            <h2>Description</h2>
            <p className="item-details-description">{item.description || 'No description provided for this listing yet.'}</p>
          </section>

          <section className="item-details-section">
            <h2>Features &amp; specifications</h2>
            <div className="item-details-features">
              {features.map((feature, index) => (
                <div className="item-details-feature" key={`${feature}-${index}`}>{feature}</div>
              ))}
            </div>
          </section>

          <div className={`item-details-availability${isAvailable ? '' : ' is-unavailable'}`} role="status">
            <span className="item-details-availability-dot" />
            {isRented ? 'Currently Rented' : isAvailable ? 'Available for rent' : 'Currently unavailable'}
          </div>

          <div className="item-details-actions">
            <button
              type="button"
              onClick={addItemToCart}
              className={`item-details-cart-button${isInCart(item.id) ? ' is-in-cart' : ''}`}
            >
              {isInCart(item.id) ? <Check size={18} /> : <ShoppingCart size={18} />}
              {isInCart(item.id) ? 'In Cart' : 'Add to Cart'}
            </button>
            <button type="button" onClick={reserveItem} className="item-details-reserve-button" disabled={!isAvailable}>
              {isRented ? 'Currently Rented' : 'Reserve Now'}
            </button>
          </div>

          {(reviewList.length > 0 || reviewCount > 0) && (
            <section className="item-details-reviews">
              <div className="item-details-reviews-heading">
                <h2>Reviews</h2>
                {reviewList.length > 2 && (
                  <button
                    type="button"
                    className="item-details-review-toggle"
                    onClick={() => setShowAllReviews(value => !value)}
                  >
                    {showAllReviews ? 'See less' : `See all (${reviewList.length})`}
                  </button>
                )}
              </div>
              {reviewList.length === 0 ? (
                <p className="item-details-description">
                  {reviewCount > 0 ? `Rated ${item.rating} by ${reviewCount} renter${reviewCount === 1 ? '' : 's'}` : 'No reviews yet'} — details after your rental.
                </p>
              ) : (
                reviewList.slice(0, showAllReviews ? undefined : 2).map((review, index) => (
                  <article className="item-details-review" key={`${review.author}-${index}`}>
                    <div className="item-details-review-top">
                      <div className="item-details-review-avatar">{review.author[0]}</div>
                      <div className="item-details-review-author">
                        {review.author}
                        <span className="item-details-review-date">{review.date}</span>
                      </div>
                      <div className="item-details-review-stars" aria-label={`${review.rating} out of 5 stars`}>
                        {[...Array(5)].map((_, starIndex) => (
                          <Star
                            key={starIndex}
                            size={12}
                            color={starIndex < review.rating ? 'var(--rating-star)' : 'var(--line-1)'}
                            fill={starIndex < review.rating ? 'var(--rating-star)' : 'none'}
                          />
                        ))}
                      </div>
                    </div>
                    <p className="item-details-review-text">{review.text}</p>
                  </article>
                ))
              )}
            </section>
          )}
        </section>
      </div>

      {showImagePreview && (
        <div
          className="item-details-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`Image preview for ${item.title}`}
          onClick={() => setShowImagePreview(false)}
        >
          <button
            type="button"
            className="item-details-lightbox-close"
            onClick={() => setShowImagePreview(false)}
            aria-label="Close image preview"
          >
            <X size={22} />
          </button>
          <img
            className="item-details-lightbox-image"
            src={images[selectedImage]}
            alt={item.title}
            onClick={event => event.stopPropagation()}
          />
        </div>
      )}

      {showShareSheet && <ShareSheet item={item} onClose={() => setShowShareSheet(false)} />}
    </div>
  );
}
