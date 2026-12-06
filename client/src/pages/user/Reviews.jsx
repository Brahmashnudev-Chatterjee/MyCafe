import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../../api";
import { useAuth } from "../../context/AuthContext";
import { useNotifications } from "../../context/NotificationContext";
import LoadingSkeleton from "../../components/LoadingSkeleton";

const emptyReview = { rating: 5, title: "", content: "" };
const dates = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" });
const feedTitle = "Guest reviews";

export default function Reviews() {
  const { user } = useAuth();
  const { notify } = useNotifications();
  const [reviews, setReviews] = useState([]);
  const [form, setForm] = useState(emptyReview);
  const [editingId, setEditingId] = useState(null);
  const [feedError, setFeedError] = useState("");
  const [editorError, setEditorError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const editorHeading = useRef(null);
  const editorTitle = editingId ? "Edit your review" : "Write a review";

  async function load() {
    const { reviews: items } = await apiRequest("/reviews");
    setReviews(items);
    setFeedError("");
  }

  useEffect(() => {
    load().catch((error) => setFeedError(error.message)).finally(() => setLoading(false));
  }, []);

  async function submit(event) {
    event.preventDefault();
    setEditorError("");
    setSaving(true);
    try {
      await apiRequest(editingId ? `/reviews/${editingId}` : "/reviews", {
        method: editingId ? "PATCH" : "POST",
        body: JSON.stringify({ ...form, rating: Number(form.rating) })
      });
      notify(editingId ? "Review updated." : "Review posted.");
      setForm(emptyReview);
      setEditingId(null);
      await load().catch((error) => setFeedError(error.message));
    } catch (error) {
      setEditorError(error.message);
    } finally {
      setSaving(false);
    }
  }

  function edit(review) {
    setEditingId(review._id);
    setForm({ rating: review.rating, title: review.title || "", content: review.content });
    setEditorError("");
    editorHeading.current.focus();
  }

  return (
    <main className="operations-page reviews-page">
      <header className="reviews-heading">
        <div>
          <h1>Community Reviews</h1>
          <p className="page-intro">Read what guests ordered and share how your visit went.</p>
        </div>
        <a className="button button-secondary reviews-jump" href="#review-editor">Write a review</a>
      </header>

      <div className="reviews-layout">
        <section className="reviews-feed" aria-label={feedTitle}>
          <h2>{feedTitle}</h2>
          {feedError && <p role="alert" className="notice">{feedError}</p>}
          {loading ? <LoadingSkeleton lines={4} label="Loading reviews" /> : (
            <div className="review-list">
              {!feedError && reviews.length === 0 && <p className="empty-state">No reviews have been posted yet.</p>}
              {reviews.map((review) => (
                <ReviewEntry key={review._id} review={review} userId={user?.id} reload={load} onEdit={() => edit(review)} />
              ))}
            </div>
          )}
        </section>

        <form className="review-form" onSubmit={submit} aria-label={editorTitle}>
          <h2 id="review-editor" tabIndex={-1} ref={editorHeading}>{editorTitle}</h2>
          <p className="review-editor-note">Your review will appear on the public Café Rasa site.</p>
          {editorError && <p className="form-status error" role="alert">{editorError}</p>}
          <label>
            Rating
            <select value={form.rating} onChange={(event) => setForm({ ...form, rating: Number(event.target.value) })}>
              {[5, 4, 3, 2, 1].map((rating) => <option value={rating} key={rating}>{rating} {rating === 1 ? "star" : "stars"}</option>)}
            </select>
          </label>
          <label>
            <span>Title <span className="review-optional">(optional)</span></span>
            <input value={form.title} maxLength={120} onChange={(event) => setForm({ ...form, title: event.target.value })} />
          </label>
          <label>
            Your review
            <textarea rows="4" minLength={3} maxLength={2000} value={form.content} onChange={(event) => setForm({ ...form, content: event.target.value })} required />
          </label>
          <div className="review-editor-actions">
            <button type="submit" disabled={saving}>{saving ? "Saving…" : editingId ? "Save changes" : "Post review"}</button>
            {editingId && <button className="secondary-action" type="button" disabled={saving} onClick={() => { setEditingId(null); setForm(emptyReview); setEditorError(""); }}>Cancel edit</button>}
          </div>
        </form>
      </div>
    </main>
  );
}

function ReviewEntry({ review, userId, reload, onEdit }) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [liking, setLiking] = useState(false);
  const [commenting, setCommenting] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const author = review.userId?.name?.trim() || "Café Rasa guest";
  const initials = author.split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0]).join("");
  const ownerId = review.userId?._id || review.userId;
  const liked = review.likes.some((id) => (id?._id || id) === userId);
  const date = new Date(review.createdAt);
  const hasDate = Boolean(review.createdAt) && Number.isFinite(date.getTime());
  const commentPanel = `review-comments-${review._id}`;

  async function toggleLike() {
    setError("");
    setLiking(true);
    try {
      await apiRequest(`/reviews/${review._id}/like`, { method: "POST" });
      await reload();
    } catch (cause) {
      setError(cause.message);
    } finally {
      setLiking(false);
    }
  }

  async function submitComment(event) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setError("");
    setCommenting(true);
    try {
      await apiRequest(`/reviews/${review._id}/comments`, { method: "POST", body: JSON.stringify({ text }) });
      setDraft("");
      await reload();
    } catch (cause) {
      setError(cause.message);
    } finally {
      setCommenting(false);
    }
  }

  return (
    <article className="community-review">
      <header className="review-meta">
        <span className="review-avatar" aria-hidden="true">{initials}</span>
        <div className="review-author">
          <strong>{author}</strong>
          {hasDate && <time dateTime={date.toISOString()}>{dates.format(date)}</time>}
        </div>
        <span className="review-stars">
          <span aria-hidden="true">{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}</span>
          <span className="sr-only">{review.rating} out of 5 stars</span>
        </span>
      </header>
      <h3>{review.title || "Café Rasa visit"}</h3>
      <p className="review-body">{review.content}</p>
      <div className="review-actions">
        <button type="button" className="review-action" aria-pressed={liked} disabled={liking} onClick={toggleLike}>Like <span>{review.likes.length}</span></button>
        <button type="button" className="review-action" aria-expanded={showComments} aria-controls={commentPanel} onClick={() => setShowComments(!showComments)}>Comments <span>{review.comments.length}</span></button>
        {userId && ownerId === userId && <button type="button" className="review-action" onClick={onEdit}>Edit your review</button>}
      </div>
      {error && <p role="alert" className="notice">{error}</p>}
      <div id={commentPanel} className="review-comments" hidden={!showComments}>
        {review.comments.length > 0 && <ul className="review-thread">
          {review.comments.map((comment) => (
            <li key={comment._id}>
              <strong>{comment.userId?.name || "Guest"}</strong>
              <p>{comment.text}</p>
            </li>
          ))}
        </ul>}
        <form className="review-reply" onSubmit={submitComment}>
          <label htmlFor={`comment-${review._id}`}>Add a comment</label>
          <div className="comment-input">
            <input id={`comment-${review._id}`} value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={500} required />
            <button type="submit" disabled={commenting || !draft.trim()}>{commenting ? "Posting…" : "Post comment"}</button>
          </div>
        </form>
      </div>
    </article>
  );
}
