import { useState } from 'react';
import { Check, ChevronRight, Heart, Info, MapPin, Star } from 'lucide-react';
import PropTypes from 'prop-types';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../contexts/AppContext';
import RentifyModal from './RentifyModal';

// Fills in when a listing carries fewer than 2 features, so every card
// always shows at least 2 (and never more than 4) feature chips.
const FEATURE_FALLBACKS = ['High quality', 'Good condition'];

export default function ItemCard({ item }) {
  const navigate = useNavigate();
  const { toggleFavorite, isFavorited } = useApp();
  const favorited = isFavorited(item.id);
  const [showDetails, setShowDetails] = useState(false);
  const openItem = () => navigate(`/item/${item.id}`);

  // "Active" = open for renting. Admin-listed items carry an explicit
  // isActive flag; plain customer listings fall back to availability.
  const isRented = Boolean(item.isRented);
  const active = (item.isActive !== undefined ? item.isActive : item.available !== false) && !isRented;

  // Min 2 / max 4 feature chips on the card; everything else lives in the
  // details modal so the card stays compact.
  const allFeatures = Array.isArray(item.features) ? item.features : [];
  const shownFeatures = allFeatures.slice(0, 4);
  const visibleFeatures = shownFeatures.length >= 2
    ? shownFeatures
    : [...shownFeatures, ...FEATURE_FALLBACKS.filter(f => !shownFeatures.includes(f))].slice(0, 2);
  const hiddenCount = Math.max(0, allFeatures.length - 4);

  return (
    <article className="item-card">
      <button className="item-card-media" onClick={openItem} aria-label={`View ${item.title}`}>
        <img className="item-card-image" src={item.image} alt={item.title} loading="lazy" decoding="async" />
        <span className={`item-card-availability${isRented ? ' rented' : active ? '' : ' unavailable'}`}>
          {isRented ? 'Rented' : active ? 'Available' : 'Unavailable'}
        </span>
        <span
          className={`item-card-status-dot${active ? '' : ' is-inactive'}`}
          role="img"
          aria-label={isRented ? 'Currently rented' : active ? 'Active for rental' : 'Inactive — not currently open for rental'}
          title={isRented ? 'Currently rented' : active ? 'Active for rental' : 'Inactive — not currently open for rental'}
        />
      </button>
      <button
        className="item-card-favorite"
        onClick={() => toggleFavorite(item.id)}
        aria-label={favorited ? `Remove ${item.title} from favorites` : `Add ${item.title} to favorites`}
        aria-pressed={favorited}
      >
        <Heart size={17} fill={favorited ? 'currentColor' : 'none'} />
      </button>
      <div className="item-card-content">
        <button className="item-card-title" onClick={openItem}>{item.title}</button>
        <div className="item-card-rating">
          <Star size={14} fill="var(--rating-star)" color="var(--rating-star)" aria-hidden="true" />
          <span>{item.rating} ({item.reviews})</span>
        </div>
        <div className="item-card-location">
          <MapPin size={14} aria-hidden="true" />
          <span>{item.distance || item.location}</span>
        </div>
        <div className="item-card-features" aria-label={`Features of ${item.title}`}>
          {visibleFeatures.map((feature) => (
            <button
              key={feature}
              type="button"
              className="item-card-feature"
              onClick={() => setShowDetails(true)}
              aria-label={`Open details for ${item.title}`}
            >
              {feature}
            </button>
          ))}
          {hiddenCount > 0 && (
            <button
              type="button"
              className="item-card-feature-more"
              onClick={() => setShowDetails(true)}
              aria-label={`See ${hiddenCount} more details for ${item.title}`}
            >
              +{hiddenCount} <ChevronRight size={12} aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="item-card-price">
          ₱{item.price}<small>/{item.pricePeriod || 'day'}</small>
        </div>
        <button className="item-card-rent" onClick={openItem} disabled={!active}>
          {isRented ? 'Rented' : 'Rent now'} <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>

      {showDetails && (
        <RentifyModal
          title={item.title}
          subtitle={`${item.distance || item.location ? `${item.distance || item.location} · ` : ''}₱${item.price}/${item.pricePeriod || 'day'}`}
          icon={Info}
          onClose={() => setShowDetails(false)}
          maxWidth="420px"
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <span
              style={{
                width: 9, height: 9, borderRadius: '50%', flexShrink: 0,
                background: active ? '#22C55E' : 'var(--ink-4)',
                boxShadow: active ? '0 0 0 3px rgba(34,197,94,.25)' : '0 0 0 3px rgba(82,103,128,.2)',
              }}
              aria-hidden="true"
            />
            <span style={{ fontSize: 12, fontWeight: 700, color: active ? 'var(--ink-1)' : 'var(--ink-3)' }}>
              {isRented ? 'Currently Rented — ongoing rental' : active ? 'Active — open for rental' : 'Inactive — not currently open for rental'}
            </span>
            <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, color: 'var(--ink-3)' }}>
              <Star size={12} fill="var(--rating-star)" color="var(--rating-star)" aria-hidden="true" />
              {item.rating}
            </span>
          </div>

          {item.description ? (
            <p style={{ fontSize: 13, color: 'var(--ink-2)', lineHeight: 1.6, marginBottom: 14 }}>{item.description}</p>
          ) : null}

          <h3 style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink-1)', margin: '0 0 8px' }}>
            Features &amp; details
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 18 }}>
            {(allFeatures.length ? allFeatures : FEATURE_FALLBACKS).map((feature, index) => (
              <div key={`${feature}-${index}`} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--ink-2)' }}>
                <Check size={14} color="var(--primary)" aria-hidden="true" />
                {feature}
              </div>
            ))}
          </div>

          <button className="btn-primary" style={{ width: '100%' }} onClick={() => { setShowDetails(false); openItem(); }}>
            View full listing
          </button>
        </RentifyModal>
      )}
    </article>
  );
}

ItemCard.propTypes = {
  item: PropTypes.shape({
    id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
    title: PropTypes.string.isRequired,
    image: PropTypes.string,
    price: PropTypes.number,
    pricePeriod: PropTypes.string,
    rating: PropTypes.number,
    reviews: PropTypes.oneOfType([PropTypes.number, PropTypes.array]),
    distance: PropTypes.string,
    location: PropTypes.string,
    available: PropTypes.bool,
    isRented: PropTypes.bool,
    isActive: PropTypes.bool,
    features: PropTypes.arrayOf(PropTypes.string),
    description: PropTypes.string,
  }).isRequired,
}
