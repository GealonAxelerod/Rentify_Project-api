import { useState } from 'react';
import { Camera, Gamepad2, House, LayoutGrid, Shirt, SlidersHorizontal, Smartphone, Trophy, Wrench } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import ItemCard from '../../components/ItemCard';
import { useApp } from '../../contexts/AppContext';
import BackButton from '../../components/BackButton';
import SearchBar from '../../components/SearchBar';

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

export default function Search() {
  const [searchParams] = useSearchParams();
  // Live category list: real backend names when they exist, built-in keys
  // otherwise — the strip always matches what item.category can hold.
  const { items, categories } = useApp();
  const [query, setQuery] = useState(() => searchParams.get('q') || '');
  const [category, setCategory] = useState(() => searchParams.get('category') || 'all');
  const [sortBy, setSortBy] = useState('price');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [maxPrice, setMaxPrice] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [minRating, setMinRating] = useState('');

  let results = items.filter(item => {
    const matchQ = !query || item.title.toLowerCase().includes(query.toLowerCase()) || item.category.toLowerCase().includes(query.toLowerCase());
    const matchCat = category === 'all' || item.category === category;
    const matchPrice = !maxPrice || item.price <= Number(maxPrice);
    const matchStock = !inStockOnly || item.available;
    const matchRating = !minRating || item.rating >= Number(minRating);
    return matchQ && matchCat && matchPrice && matchStock && matchRating;
  });

  if (sortBy === 'price') results = [...results].sort((a, b) => a.price - b.price);
  else if (sortBy === 'rating') results = [...results].sort((a, b) => b.rating - a.rating);

  return (
    <div className="page search-page">
      {/* Sticky Header */}
      <div className="home-section search-sticky-header">
        <div className="search-title-row">
          <BackButton label="Back to previous page" />
          <h1>Browse rentals</h1>
        </div>
        {/* Search Bar */}
        <div className="search-page-tools">
          <SearchBar value={query} onChange={setQuery} onSearch={setQuery} />
          <button
            className={`search-filter-toggle${filtersOpen ? ' active' : ''}`}
            onClick={() => setFiltersOpen(open => !open)}
            aria-pressed={filtersOpen}
            aria-label="Toggle search filters"
          >
            <SlidersHorizontal size={18} color={filtersOpen ? 'white' : 'var(--ink-3)'} />
          </button>
        </div>
        {filtersOpen && (
          <div className="search-filter-panel">
            <label className="search-filter-group">
              Max $/day
              <input
                type="number" min="0" value={maxPrice}
                onChange={e => setMaxPrice(e.target.value)}
                placeholder="e.g. 500"
                className="search-filter-control"
              />
            </label>
            <label className="search-filter-group search-filter-stock">
              <input className="search-filter-checkbox" type="checkbox" checked={inStockOnly} onChange={e => setInStockOnly(e.target.checked)} />
              Available now
            </label>
            <label className="search-filter-group">
              Min rating
              <select
                value={minRating}
                onChange={e => setMinRating(e.target.value)}
                className="search-filter-control"
              >
                <option value="">Any</option>
                <option value="4.8">4.8+</option>
                <option value="4.5">4.5+</option>
                <option value="4.0">4.0+</option>
              </select>
            </label>
            {(maxPrice || inStockOnly || minRating) && (
              <button
                className="search-filter-clear"
                onClick={() => { setMaxPrice(''); setInStockOnly(false); setMinRating(''); }}
              >
                Clear filters
              </button>
            )}
          </div>
        )}
      </div>

      <div className="search-page-content">
        <div className="home-category-strip" role="group" aria-label="Rental categories">
          {categories.map(cat => {
            // Real category names that have no dedicated icon fall back to the
            // grid glyph instead of crashing the strip.
            const Icon = CATEGORY_ICONS[cat.id] || LayoutGrid;
            const selected = category === cat.id;
            return (
              <button
                className={`home-category-pill${selected ? ' active' : ''}`}
                key={cat.id}
                onClick={() => setCategory(cat.id)}
                aria-pressed={selected}
                type="button"
              >
                <Icon size={18} aria-hidden="true" />
                <span>{cat.id === 'home' ? 'Household' : cat.label}</span>
              </button>
            );
          })}
        </div>

        <section className="home-section search-results-section" aria-label="Rental listings">
          <div className="search-results-toolbar">
            <span className="search-results-count">{results.length} results</span>
            <label className="search-sort-control">
              <select aria-label="Sort results" value={sortBy} onChange={event => setSortBy(event.target.value)}>
                <option value="price">Price: Low to High</option>
                <option value="rating">Top rated</option>
              </select>
            </label>
          </div>

          {results.length === 0 ? (
            <div className="search-results-empty">
              <div className="search-results-empty-icon" aria-hidden="true">🔍</div>
              <p className="search-results-empty-title">No items found</p>
              <p className="search-results-empty-message">Try adjusting your search or filters</p>
            </div>
          ) : (
            <div className="rental-grid home-featured-grid">
              {results.map(item => <ItemCard key={item.id} item={item} />)}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
