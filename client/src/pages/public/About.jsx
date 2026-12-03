import { Link } from "react-router-dom";

export default function About() {
  return (
    <section className="content-page">
      <h1>About Café Rasa</h1>
      <div className="story-grid">
        <div className="prose">
          <p>Rasa is the idea that flavour and feeling are connected. It’s the name we chose for a café built around coffee, snacks and Indian hospitality.</p>
          <h2>Ordering at the café</h2>
          <p>Browse the menu before your visit. Once you’re seated, sign in and use your table ID to order and follow its progress.</p>
          <Link className="button button-secondary" to="/menu">Browse the menu</Link>
        </div>
        <aside className="visit-info">
          <h2>Opening hours</h2>
          <p>Every day, 8:00 AM to 10:30 PM</p>
          <Link to="/enquiry">Ask about your visit</Link>
        </aside>
      </div>
    </section>
  );
}
