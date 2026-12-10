import { useState } from 'react';
import { Camera, Gamepad2, House, LayoutGrid, MapPin, Shirt, Smartphone, TrendingUp, Trophy, Wrench } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import ItemCard from '../../components/ItemCard';
import MarketplaceHero from '../../components/MarketplaceHero';
import { useApp } from '../../contexts/AppContext';

const CATEGORY_ICONS = {
  all: LayoutGrid,
  electronics: Smartphone,
  cameras: Camera,
  gaming: Gamepad2,
  tools: Wrench,
  sports: Trophy,
  fashion: Shirt,
  home: House,
};

export default function Home() {
  const navigate = useNavigate();
  // Live category list: real backend names when they exist, built-in keys
  // otherwise — the strip always matches what item.category can hold.
  const { items, user, rentals, categories } = useApp();
  const [activeCat, setActiveCat] = useState('all');
  const [location, setLocation] = useState('San Francisco, CA');
  const [editingLocation, setEditingLocation] = useState(false);
  const [locationDraft, setLocationDraft] = useState('San Francisco, CA');
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const filtered = activeCat === 'all' ? items : items.filter(i => i.category === activeCat);
  const explicitFeatured = filtered.filter(i => i.featured);
  const featured = explicitFeatured.length > 0 ? explicitFeatured : filtered.slice(0, 4);
  const nearbyItems = activeCat === 'all' && explicitFeatured.length > 0
    ? filtered.filter(item => !item.featured)
    : filtered;
  const searchUrl = activeCat === 'all' ? '/search' : `/search?category=${encodeURIComponent(activeCat)}`;

  // Most rented: rank items by how often they appear in the customer's rental history,
  // scoped to the currently selected category.
  const rentalCounts = {};
  rentals.forEach(r => {
    const title = r.item || (r.itemId ? (items.find(i => i.id === r.itemId) || {}).title : null);
    if (title) rentalCounts[title] = (rentalCounts[title] || 0) + 1;
  });
  const mostRented = filtered
    .filter(i => rentalCounts[i.title] > 0)
    .sort((a, b) => rentalCounts[b.title] - rentalCounts[a.title])
    .slice(0, 6);
  const popularItems = mostRented.length ? mostRented : featured.length ? featured : filtered.slice(0, 6);
  const isFromHistory = mostRented.length > 0;

  return (
    <div className="page home-page">
      <div className="home-location-bar">
        <p className="home-greeting">{greeting}{user?.name ? `, ${user.name.split(' ')[0]}` : ' 👋'}</p>
        <div className="home-location">
          <MapPin size={15} aria-hidden="true" />
          {editingLocation ? (
            <input
              className="home-location-input"
              value={locationDraft}
              onChange={e => setLocationDraft(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && locationDraft.trim()) {
                  setLocation(locationDraft.trim());
                  setEditingLocation(false);
                }
                if (e.key === 'Escape') setEditingLocation(false);
              }}
              autoFocus
            />
          ) : (
            <span>{location}</span>
          )}
          {editingLocation ? (
            <button className="home-inline-action" onClick={() => { if (locationDraft.trim()) setLocation(locationDraft.trim()); setEditingLocation(false); }}>Save</button>
          ) : (
            <button className="home-inline-action" onClick={() => { setLocationDraft(location); setEditingLocation(true); }}>Change</button>
          )}
        </div>
      </div>

      <MarketplaceHero
        items={filtered.length ? filtered : items}
        onSearch={query => {
          const params = new URLSearchParams();
          if (query) params.set('q', query);
          if (activeCat !== 'all') params.set('category', activeCat);
          const qs = params.toString();
          navigate(qs ? `/search?${qs}` : '/search');
        }}
      />

      <div className="home-category-strip" role="group" aria-label="Rental categories">
        {categories.map(cat => {
          // Real category names that have no dedicated icon fall back to the
          // grid glyph instead of crashing the strip.
          const Icon = CATEGORY_ICONS[cat.id] || LayoutGrid;
          const selected = activeCat === cat.id;
          return (
            <button
              className={`home-category-pill${selected ? ' active' : ''}`}
              key={cat.id}
              onClick={() => setActiveCat(cat.id)}
              aria-pressed={selected}
              type="button"
            >
              <Icon size={17} aria-hidden="true" />
              <span>{cat.id === 'home' ? 'Household' : cat.label}</span>
            </button>
          );
        })}
      </div>

      {/* Featured Section */}
      {activeCat === 'all' && (
        <section className="home-section">
          <div className="home-section-heading">
            <h2>Featured Items</h2>
            <button onClick={() => navigate(searchUrl)}>Browse all <span aria-hidden="true">→</span></button>
          </div>
          <div className="rental-grid home-featured-grid">
            {featured.map(item => (
              <ItemCard key={item.id} item={item} />
            ))}
          </div>
        </section>
      )}

      <section className="home-section">
        <div className="home-section-heading">
          <h2>New to List</h2>
          <button onClick={() => navigate(searchUrl)}>See all <span aria-hidden="true">→</span></button>
        </div>
        {nearbyItems.length === 0 ? (
          <p className="home-section-description">No items listed in this category yet.</p>
        ) : (
          <div className="rental-grid">
            {nearbyItems.map(item => <ItemCard key={item.id} item={item} />)}
          </div>
        )}
      </section>

      <section className="home-section home-most-rented">
        <div className="home-section-heading">
          <div className="home-heading-with-icon">
            <h2>Most rented</h2>
            {isFromHistory && <TrendingUp size={15} color="var(--accent)" />}
          </div>
          <button onClick={() => navigate(searchUrl)}>See all <span aria-hidden="true">→</span></button>
        </div>
        <p className="home-section-description">
          {isFromHistory ? 'Items customers rent the most' : 'Popular picks right now'}
        </p>
        {popularItems.length === 0 ? (
          <p className="home-section-description">No rentals in this category yet.</p>
        ) : (
          <div className="home-popular-list">
            {popularItems.map((item, idx) => (
              <button key={item.id} className="home-popular-item" onClick={() => navigate(`/item/${item.id}`)}>
                <span className={`home-popular-rank${idx === 0 ? ' first' : ''}`}>{idx + 1}</span>
                <img src={item.image} alt="" />
                <div className="home-popular-copy">
                  <span>{item.title}</span>
                  <small>
                    {isFromHistory ? `${rentalCounts[item.title]} rental${rentalCounts[item.title] === 1 ? '' : 's'}` : `₱${item.price}/day`}
                  </small>
                </div>
                <span className="home-popular-price">₱{item.price}<small>/day</small></span>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
