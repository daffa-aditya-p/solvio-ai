import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import Lenis from 'lenis';
import { ArrowRight, ArrowUp, Award, Leaf, Search, ShieldCheck, ShoppingBag, Truck, X } from 'lucide-react';
import { KitoMascot } from '../components/KitoMascot';
import { useAuth } from '../context/AuthContext';
import { useLandingScroll } from '../hooks/useLandingScroll';
import { useReveal } from '../hooks/useReveal';
import './landing.css';

const collections = [
  {
    name: 'Modular Shelving Units',
    image: 'woodcraft-shelving.webp',
    alt: 'Open walnut shelving with books and a ceramic vase.',
    modules: 'Open shelving',
    description: 'Group open bays for the books and ceramics you want to keep in view.',
  },
  {
    name: 'Living Room Systems',
    image: 'woodcraft-living.webp',
    alt: 'Low walnut sideboard with an open center bay beside a linen sofa.',
    modules: 'Low storage',
    description: 'Leave a bay open for the pieces you use often. Close the doors on the rest.',
  },
  {
    name: 'Bedroom Modular Storage',
    image: 'woodcraft-bedroom.webp',
    alt: 'Walnut wardrobe and matching drawers beside a linen-covered bed.',
    modules: 'Closed storage',
    description: 'Pair hanging space with drawers for folded clothes and linens.',
  },
];

const features = [
  { Icon: Leaf, label: 'Natural wood', detail: 'Warm grain and texture' },
  { Icon: Award, label: 'Modular design', detail: 'Individual components' },
  { Icon: Truck, label: 'Flat-pack assembly', detail: 'A parts list for each item' },
  { Icon: ShieldCheck, label: 'Warranty review', detail: 'Eligibility checked per case' },
];

const steps = [
  ['Log the part issue', 'Find the order and record which part is missing or damaged. Add photos for the review.'],
  ['Check the part and warranty', 'KITO checks the bill of materials and warranty, then looks for stock or a technician slot.'],
  ['Review the proposal', 'A supervisor reviews the proposal before any reservation or service request.'],
  ['Confirm completion', 'A supervisor confirms when the replacement or service is complete.'],
];

const workflow = [
  ['Identify the component', 'BOM match: LEG-001 · Table leg'],
  ['Check warranty eligibility', 'Core decision: ELIGIBLE'],
  ['Check another warehouse', 'The first warehouse has no stock, so KITO checks WH-JKT-02 in the same run.'],
  ['Review the proposal', 'A supervisor must approve it before Core reserves stock or creates a service request.'],
];

const navigation = [
  ['home', 'Home'],
  ['products', 'Products'],
  ['gallery', 'Gallery'],
  ['about', 'About'],
  ['contact', 'Contact'],
] as const;

export function LandingPage() {
  const { user } = useAuth();
  const claimTo = user ? '/cases/new' : '/login?next=%2Fcases%2Fnew';
  const [menuOpen, setMenuOpen] = useState(false);
  const [panel, setPanel] = useState<'search' | 'cart' | null>(null);
  const [query, setQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const page = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const mobileNav = useRef<HTMLElement>(null);
  const visibleCollections = collections.filter((item) => item.name.toLowerCase().includes(appliedQuery.toLowerCase()));
  const { scrolled, activeSection, highlightedSection, selectSection, surface } = useLandingScroll(page);
  useReveal(page, appliedQuery);

  useEffect(() => {
    const scroller = new Lenis({
      autoRaf: true,
      lerp: 0.16,
      respectReducedMotion: true,
      virtualScroll: ({ deltaX, deltaY, event }) =>
        !dialog.current?.open && !event.shiftKey && Math.abs(deltaY) > Math.abs(deltaX),
    });
    return () => scroller.destroy();
  }, []);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Solvio | Furniture & After-Sales Care';
    return () => { document.title = previousTitle; };
  }, []);
  useEffect(() => {
    if (panel && !dialog.current?.open) dialog.current?.showModal();
  }, [panel]);

  useEffect(() => {
    if (!menuOpen) return;
    const desktop = window.matchMedia('(min-width: 761px)');

    function dismissOutside(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node) || mobileNav.current?.contains(target) || menuTrigger.current?.contains(target)) return;
      setMenuOpen(false);
    }

    function dismissWithEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      menuTrigger.current?.focus({ preventScroll: true });
      setMenuOpen(false);
    }

    function resetAtDesktop() {
      if (desktop.matches) setMenuOpen(false);
    }

    document.addEventListener('pointerdown', dismissOutside);
    document.addEventListener('keydown', dismissWithEscape);
    desktop.addEventListener('change', resetAtDesktop);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside);
      document.removeEventListener('keydown', dismissWithEscape);
      desktop.removeEventListener('change', resetAtDesktop);
    };
  }, [menuOpen]);

  function searchCollections(event: FormEvent) {
    event.preventDefault();
    setAppliedQuery(query.trim());
    dialog.current?.close();
    document.getElementById('products')?.scrollIntoView();
  }

  const sectionLinks = navigation.map(([id, label]) => (
    <a key={id} href={`#${id}`} aria-current={activeSection === id ? 'location' : undefined} data-highlighted={highlightedSection === id ? '' : undefined} onClick={(event) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      selectSection(id);
      if (menuOpen) menuTrigger.current?.focus({ preventScroll: true });
      setMenuOpen(false);
    }}>{label}</a>
  ));

  return (
    <div className="woodcraft" lang="en" ref={page} data-surface={surface}>
      <a className="wc-skip" href="#woodcraft-main">Skip to content</a>
      <header className={scrolled ? 'wc-header is-scrolled' : 'wc-header'}>
        <div className="wc-header-bar">
          <a href="#home" className="wc-brand"><img className="wc-brand-mark" src="/images/solvio-mark.svg" alt="" width="34" height="38" /><span>Solvio<small>Furniture &amp; care</small></span></a>
          <button ref={menuTrigger} type="button" className="wc-icon wc-menu" aria-expanded={menuOpen} aria-controls="woodcraft-mobile-nav" onClick={() => setMenuOpen((open) => !open)}>
            <span className="wc-menu-glyph" aria-hidden="true" />
            <span>Menu</span>
          </button>
          <nav aria-label="Solvio navigation" className="wc-navigation wc-desktop-nav">{sectionLinks}</nav>
          <nav ref={mobileNav} id="woodcraft-mobile-nav" aria-label="Solvio navigation" className={`wc-navigation wc-mobile-nav${menuOpen ? ' is-open' : ''}`} inert={!menuOpen} data-lenis-prevent>
            {sectionLinks}
            <div className="wc-mobile-account">
              <Link to={user ? '/cases' : '/login'} className="wc-mobile-account-link" onClick={() => setMenuOpen(false)}>{user ? 'Open workspace' : 'Log in'}</Link>
            </div>
          </nav>
          <div className="wc-header-tools">
            <button className="wc-icon" aria-label="Search collections" onClick={() => { setMenuOpen(false); setPanel('search'); }}><Search aria-hidden="true" /></button>
            <button className="wc-icon wc-cart" aria-label="Cart, 0 items" onClick={() => { setMenuOpen(false); setPanel('cart'); }}><ShoppingBag aria-hidden="true" /><span aria-hidden="true">0</span></button>
          </div>
        </div>
      </header>
      <section className="wc-opening" id="home" aria-label="Solvio furniture">
        <img className="wc-room" src="/images/woodcraft-room-photo-v2.png" width="1672" height="941" fetchPriority="high" alt="Walnut-paneled room with a linen armchair and a round wooden table in afternoon light." />
        <div className="wc-hero-copy">
          <h1>Wood furniture,<br /><em>piece by piece.</em></h1>
          <p>Open shelving and low cabinets in modular layouts, with a parts list for each flat-pack system.</p>
          <div className="wc-hero-actions">
            <a className="wc-button" href="#products">Browse collections <ArrowRight size={18} aria-hidden="true" /></a>
            <a className="wc-button wc-outline" href="#care">Find help with a part</a>
          </div>
        </div>
      </section>

      <main id="woodcraft-main" tabIndex={-1}>
        <aside className="wc-benefits" aria-label="Furniture and service features">
          {features.map(({ Icon, label, detail }) => (
            <div key={label}><Icon aria-hidden="true" /><p><strong>{label}</strong><small>{detail}</small></p></div>
          ))}
        </aside>

        <div className="wc-content">
          <section id="products" className="wc-section wc-collections" aria-labelledby="collections-title">
            <div className="wc-section-heading" data-reveal="">
              <div><p className="wc-kicker">The Solvio collection</p><h2 id="collections-title">Storage by the room</h2></div>
              <p>Open shelving for books and objects. Low cabinets for the living room. Drawers and wardrobes for the bedroom.</p>
            </div>
            {appliedQuery && (
              <div className="wc-results">
                <span role="status">{visibleCollections.length} {visibleCollections.length === 1 ? 'collection' : 'collections'} for “{appliedQuery}”</span>
                <button onClick={() => { setAppliedQuery(''); setQuery(''); }}>Clear search</button>
              </div>
            )}
            <div className="wc-collection-grid" id="gallery">
              {visibleCollections.map((item, index) => (
                <article key={item.name} className="wc-product" data-reveal={Math.min(index, 4)}>
                  <div className="wc-product-frame">
                    <img className="wc-product-visual" src={`/images/${item.image}`} alt={item.alt} width="960" height="720" loading="lazy" decoding="async" />
                  </div>
                  <p className="wc-product-meta">{item.modules}</p>
                  <h3>{item.name}</h3>
                  <p>{item.description}</p>
                  <a href="#care" className="wc-text-link">Help with a part</a>
                </article>
              ))}
            </div>
            {visibleCollections.length === 0 && <p className="wc-empty">No matching collections. Try “living”, “shelving”, or “bedroom”.</p>}
          </section>

          <section className="wc-about wc-section" id="about" aria-labelledby="about-title">
            <span className="wc-small-leaf"><Leaf aria-hidden="true" /></span>
            <h2 id="about-title" data-reveal="">A parts list is<br /><em>a repair tool.</em></h2>
            <div data-reveal="1">
              <p>The support team can match a part on the assembly list to the item on your order before looking for a replacement.</p>
              <a href="#how-it-works" className="wc-text-link">See how we handle a part report <ArrowRight size={16} aria-hidden="true" /></a>
            </div>
          </section>

          <section id="care" className="wc-care wc-section" aria-labelledby="care-title">
            <div className="wc-care-intro">
              <p className="wc-kicker">Solvio Care Hub</p>
              <h2 id="care-title" data-reveal="">One table leg short?</h2>
              <div className="wc-kito"><KitoMascot size={215} variant="investigator" /></div>
              <p>Start with the order and a photo of what came in the box. The example shows how KITO matches the part before checking stock or service options.</p>
              <Link className="wc-button wc-dark-button" to={claimTo}>Report a part issue <ArrowRight size={18} aria-hidden="true" /></Link>
              <small>The portal is for customer service staff and supervisors.</small>
            </div>
            <div className="wc-case-preview">
              <div className="wc-preview-heading"><span>Example investigation workflow</span><h3>Case SV-2026</h3></div>
              <ol>
                {workflow.map(([title, copy], index) => (
                  <li key={title} data-reveal={Math.min(index, 4)}>
                    <span className="wc-step-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                    <div><strong>{title}</strong><p>{copy}</p></div>
                  </li>
                ))}
              </ol>
              <Link className="wc-text-link" to="/cases">Open the team portal <ArrowRight size={16} aria-hidden="true" /></Link>
            </div>
          </section>

          <section id="how-it-works" className="wc-section wc-process" aria-labelledby="process-title">
            <h2 id="process-title" data-reveal="">What happens to a part report</h2>
            <ol>
              {steps.map(([title, copy], index) => (
                <li key={title} data-reveal={Math.min(index, 4)}><span className="wc-step-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span><h3>{title}</h3><p>{copy}</p></li>
              ))}
            </ol>
          </section>

          <section className="wc-section wc-trust" aria-labelledby="trust-title">
            <div>
              <p className="wc-kicker">Inside the team portal</p>
              <h2 id="trust-title">What the team can trace</h2>
              <p>The case links the order, the part number, and the supervisor’s decision.</p>
            </div>
            <dl className="wc-trust-list">
              <div><dt>Bill of materials (BOM)</dt><dd>Links each component to its order item.</dd></div>
              <div><dt>Supervisor review</dt><dd>Records who approved or declined a proposal.</dd></div>
              <div><dt>Case history</dt><dd>Keeps evidence, decisions, and status changes together.</dd></div>
            </dl>
          </section>
        </div>
      </main>

      <footer className="wc-footer" id="contact">
        <div className="wc-footer-inner">
          <div className="wc-footer-top">
            <div className="wc-footer-brand">
              <a href="#home" className="wc-brand"><img className="wc-brand-mark" src="/images/solvio-mark.svg" alt="" width="34" height="38" />Solvio</a>
              <p>Modular wood furniture with support for missing or damaged parts.</p>
            </div>
            <nav aria-labelledby="footer-catalog">
              <h2 className="wc-footer-label" id="footer-catalog">Catalog</h2>
              <div className="wc-footer-catalog">
                <a className="wc-footer-link" href="#products">Collections</a>
                <a className="wc-footer-link" href="#gallery">Gallery</a>
                <a className="wc-footer-link" href="#about">About Solvio</a>
                <a className="wc-footer-link" href="#care">Care Hub</a>
              </div>
            </nav>
            <section className="wc-footer-support" aria-labelledby="footer-support">
              <h2 className="wc-footer-label" id="footer-support">Parts support</h2>
              <Link className="wc-footer-link wc-footer-claim" to={claimTo}>Start a part report <ArrowRight size={16} aria-hidden="true" /></Link>
              <Link className="wc-footer-link" to="/cases">Open the team portal</Link>
            </section>
          </div>
          <div className="wc-copyright">
            <p>© 2026 Solvio</p>
            <a className="wc-footer-link" href="#home">Back to top <ArrowUp size={15} aria-hidden="true" /></a>
          </div>
        </div>
      </footer>

      <dialog ref={dialog} className="wc-dialog" aria-labelledby="woodcraft-dialog-title" onClose={() => setPanel(null)}>
        <div className="wc-dialog-header">
          <h2 id="woodcraft-dialog-title">{panel === 'search' ? 'Search collections' : 'Your cart'}</h2>
          <button className="wc-icon" aria-label="Close dialog" onClick={() => dialog.current?.close()}><X aria-hidden="true" /></button>
        </div>
        {panel === 'search' ? (
          <form onSubmit={searchCollections}>
            <label htmlFor="collection-query">Collection name</label>
            <input id="collection-query" autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Living, shelving, bedroom" maxLength={100} />
            <button className="wc-button wc-dark-button" type="submit">Search collections</button>
          </form>
        ) : (
          <>
            <p>Your cart is empty.</p>
            <a className="wc-text-link" href="#products" onClick={() => dialog.current?.close()}>Browse collections <ArrowRight size={16} aria-hidden="true" /></a>
          </>
        )}
      </dialog>
    </div>
  );
}
