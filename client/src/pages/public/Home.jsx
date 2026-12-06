import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../../api";
import ContentImage from "../../components/ContentImage";
import JournalCard from "../../components/JournalCard";
import interiorPhoto from "../../assets/heritage-interior.webp";
import storyPhoto from "../../assets/heritage-story.webp";

const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const homeEndpoints = { catalog: "/menu/catalog", reviews: "/public/reviews", journal: "/public/blogs" };
const highlights = [
  { title: "Coffee & snacks", text: "Browse what’s on the menu.", to: "/menu", icon: "M4 8h13v5c0 4-3 6-6.5 6S4 17 4 13V8Zm13 1h2a3 3 0 0 1 0 6h-2M2 22h18M7 3v2m4-3v3m4-2v2" },
  { title: "Order at your table", text: "Sign in and enter your table ID.", to: "/user/menu", icon: "M5 3h14v18H5zM8 8h8m-8 4h8m-8 4h5" },
  { title: "Wi-Fi offers", text: "Find a combo for your devices.", to: "/menu#offers", icon: "M2 8a16 16 0 0 1 20 0m-17 4a11 11 0 0 1 14 0m-11 4a6 6 0 0 1 8 0m-4 4h.01" }
];

function MenuPreview({ items }) {
  return (
    <div className="editorial-grid">
      {items.map((item) => (
        <article className="editorial-card" key={item._id}>
          {item.imageUrl && <div className="editorial-media"><ContentImage src={item.imageUrl} width="384" height="256" /></div>}
          <div className="editorial-card-copy">
            <div className="card-heading"><h3>{item.name}</h3><strong>{money.format(item.price)}</strong></div>
            {item.description && <p>{item.description}</p>}
          </div>
        </article>
      ))}
    </div>
  );
}

function HomeDataStatus({ resource, empty }) {
  if (resource?.error) return <p className="home-note" role="status">This section is temporarily unavailable.</p>;
  return resource ? <p className="home-note">{empty}</p> : <p className="home-note" role="status">Loading…</p>;
}

export default function Home() {
  const [resources, setResources] = useState({});

  useEffect(() => {
    let active = true;
    for (const [key, endpoint] of Object.entries(homeEndpoints)) {
      apiRequest(endpoint)
        .then((data) => { if (active) setResources((current) => ({ ...current, [key]: { data } })); })
        .catch(() => { if (active) setResources((current) => ({ ...current, [key]: { error: true } })); });
    }
    return () => { active = false; };
  }, []);

  const catalog = resources.catalog?.data;
  const items = catalog?.items ?? [];
  const reviews = resources.reviews?.data?.reviews ?? [];
  const posts = resources.journal?.data?.blogs ?? [];
  const galleryImages = [...new Map([
    ...(catalog?.categories ?? []).map((category) => [category.bannerUrl, category.name]),
    ...items.map((item) => [item.imageUrl, item.name]),
    ...posts.map((post) => [post.coverImageUrl, post.title])
  ].filter(([src]) => src))].slice(0, 6);

  return (
    <>
      <section className="hero-cover">
        <div className="hero-cover-copy">
          <p className="eyebrow">Heritage, warmth &amp; flavour</p>
          <h1>Welcome to <span>Café Rasa</span></h1>
          <p className="hero-tagline">Every Flavour, an Emotion</p>
          <p className="hero-copy">Coffee, snacks and Indian hospitality. Find a favourite on the menu or order straight from your table.</p>
          <div className="hero-actions">
            <Link className="button" to="/menu">Browse the menu</Link>
            <Link className="button button-secondary" to="/about">About Café Rasa</Link>
          </div>
        </div>
        <figure className="hero-portrait">
          <img src={interiorPhoto} alt="Pendant lights above a wooden coffee counter" width="960" height="1280" fetchPriority="high" />
          <figcaption className="sr-only">Illustrative café photograph by Lisa Fotios.</figcaption>
        </figure>
      </section>

      <nav className="home-highlights" aria-label="Explore Café Rasa">
        {highlights.map(({ title, text, to, icon }) => (
          <Link to={to} key={title}>
            <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round"><path d={icon} /></svg>
            <span><strong>{title}</strong><small>{text}</small></span>
          </Link>
        ))}
      </nav>

      <section className="home-section home-story" aria-labelledby="home-story-title">
        <figure className="editorial-media story-photo">
          <img src={storyPhoto} alt="Illustrative café seating with a warm lamp beside a window" width="800" height="1200" loading="lazy" decoding="async" />
        </figure>
        <div>
          <h2 id="home-story-title">Our story</h2>
          <p>Rasa is the idea that flavour and feeling are connected. It’s the name we chose for a café built around coffee, snacks and Indian hospitality.</p>
          <Link className="button button-secondary" to="/about">Discover our story</Link>
        </div>
      </section>

      <section className="home-values home-section" aria-label="The Café Rasa experience">
        <h2>At the heart of Café Rasa</h2>
        <ul><li>Indian hospitality</li><li>Flavour with feeling</li><li>Time to linger</li><li>Space to get together</li></ul>
      </section>

      <section className="home-section home-introduction" aria-labelledby="your-table-title">
        <h2 id="your-table-title">From the menu to your table</h2>
        <p>Once you’re seated, use your table ID to send your order to the kitchen. You can follow its progress and settle the bill from your account.</p>
        <Link className="button button-secondary" to="/user/menu">Order at your table</Link>
      </section>

      <section className="home-section" aria-labelledby="menu-highlights-title">
        <div className="section-heading"><h2 id="menu-highlights-title">Menu highlights</h2><Link to="/menu">See the full menu</Link></div>
        {items.length > 0 ? <MenuPreview items={items.slice(0, 3)} /> : <HomeDataStatus resource={resources.catalog} empty="No menu items are available right now." />}
      </section>

      <section className="home-section home-offers" aria-labelledby="home-offers-title">
        <div>
          <h2 id="home-offers-title">Wi-Fi and snack offers</h2>
          {(catalog?.offers?.length ?? 0) > 0 ? <ul className="home-offer-list">{catalog.offers.slice(0, 3).map((offer) => (
            <li key={offer._id}><span>{offer.title}</span><strong>{money.format(offer.price)}</strong></li>
          ))}</ul> : <p>Check today’s prices and see how many devices each combo covers.</p>}
          <Link className="button button-secondary" to="/menu#offers">View daily offers</Link>
        </div>
        <div><h3>Your Café Rasa rewards</h3><p>See your points and order streak in your account after your visit.</p><Link to="/user/bills">View bills &amp; rewards</Link></div>
      </section>

      {items.length > 3 && <section className="home-section" aria-labelledby="more-menu-title">
        <div className="section-heading"><h2 id="more-menu-title">More to try</h2><Link to="/menu">Browse food &amp; drinks</Link></div>
        <MenuPreview items={items.slice(3, 6)} />
      </section>}

      <section className="home-section review-preview" aria-labelledby="community-heading">
        <h2 id="community-heading">Guest reviews</h2>
        {reviews.length > 0 ? <div className="review-grid">
          {reviews.slice(0, 3).map((review) => (
            <article key={review._id}>
              <p aria-label={`${review.rating} out of 5 stars`}>{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}</p>
              <h3>{review.title || "Café Rasa visit"}</h3>
              <blockquote>{review.content}</blockquote>
              <cite>{review.userId?.name || "Café Rasa guest"}</cite>
            </article>
          ))}
        </div> : <HomeDataStatus resource={resources.reviews} empty="No reviews have been posted yet." />}
      </section>

      <section className="home-section" aria-labelledby="home-journal-title">
        <div className="section-heading"><h2 id="home-journal-title">Services &amp; journal</h2><Link to="/services">Explore services</Link></div>
        {posts.length > 0 ? <div className="blog-grid">{posts.slice(0, 3).map((post) => <JournalCard key={post._id} post={post} />)}</div>
          : <HomeDataStatus resource={resources.journal} empty="No journal posts have been published yet." />}
      </section>

      <section className="home-section" aria-labelledby="gallery-title">
        <h2 id="gallery-title">Gallery</h2>
        {galleryImages.length > 0 ? <div className="editorial-grid home-gallery">
          {galleryImages.map(([src, alt]) => <div className="editorial-media" key={src}><ContentImage src={src} alt={alt} width="384" height="288" /></div>)}
        </div> : <p className="home-note">No gallery photos have been published yet.</p>}
      </section>
    </>
  );
}
