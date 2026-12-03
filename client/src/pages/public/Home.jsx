import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { apiRequest } from "../../api";
import cafeRasaLogo from "../../../../logo.png";

export default function Home() {
  const [reviews, setReviews] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    apiRequest("/public/reviews")
      .then(({ reviews: items }) => setReviews(items))
      .catch(() => setError(true));
  }, []);

  return (
    <>
      <section className="hero hero-cover">
        <div className="hero-cover-copy">
          <h1>Café Rasa<span>Every Flavour, an Emotion</span></h1>
          <p className="hero-copy">Coffee, snacks and table-side ordering.</p>
          <div className="hero-actions">
            <Link className="button" to="/menu">Browse the menu</Link>
            <Link className="button button-secondary" to="/about">About Café Rasa</Link>
          </div>
        </div>
        <img className="hero-emblem" src={cafeRasaLogo} alt="" width="400" height="400" />
      </section>

      <section className="offer-banner">
        <div><h2>Wi-Fi and snack offers</h2><p>Check today’s prices and see how many devices each combo covers.</p></div>
        <Link className="button button-secondary" to="/menu#offers">View daily offers</Link>
      </section>

      <section className="review-preview" aria-labelledby="community-heading">
        <h2 id="community-heading">Guest reviews</h2>
        {error ? <p role="status">Reviews are temporarily unavailable.</p> : !reviews ? <p role="status">Loading reviews…</p> : reviews.length === 0 ? <p>No reviews have been posted yet.</p> : (
          <div className="review-grid">
            {reviews.slice(0, 3).map((review) => (
              <article key={review._id}>
                <p aria-label={`${review.rating} out of 5 stars`}>{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}</p>
                <h3>{review.title || "Café Rasa visit"}</h3>
                <blockquote>{review.content}</blockquote>
                <cite>{review.userId?.name || "Café Rasa guest"}</cite>
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
