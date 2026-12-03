import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { apiRequest } from "../../api";
import ContentImage from "../../components/ContentImage";

export default function ServicesBlogs() {
  const [blogs, setBlogs] = useState(null);
  const [error, setError] = useState(false);
  const { slug } = useParams();

  useEffect(() => {
    apiRequest("/public/blogs").then(({ blogs: items }) => setBlogs(items)).catch(() => setError(true));
  }, []);

  const blog = blogs?.find((entry) => entry.slug === slug);
  if (slug) {
    return (
      <article className="content-page journal-post">
        <Link className="back-link" to="/services#journal">Back to the journal</Link>
        {error ? <p role="alert">The journal is temporarily unavailable.</p> : !blogs ? <p role="status">Loading post…</p> :
          !blog ? <h1>Post not found</h1> : <>
            <h1>{blog.title}</h1>
            <ContentImage src={blog.coverImageUrl} loading="eager" />
            <p className="journal-body">{blog.content}</p>
          </>}
      </article>
    );
  }

  return (
    <section className="content-page">
      <h1>Services &amp; Journal</h1>
      <div className="service-list">
        <section><h2>Wi-Fi at your table</h2><p>See prices, session lengths and device limits for today’s offers.</p><Link to="/menu#offers">View Wi-Fi offers</Link></section>
        <section><h2>Groups and events</h2><p>Send your preferred date and group size to ask about availability.</p><Link to="/enquiry">Send an enquiry</Link></section>
      </div>
      <section id="journal">
        <h2>From the journal</h2>
        {error ? <p role="status">The journal is temporarily unavailable.</p> :
          !blogs ? <p role="status">Loading posts…</p> : blogs.length === 0 ? <p>No posts have been published yet.</p> : (
        <div className="blog-grid">
          {blogs.map((blog) => (
            <article key={blog._id}>
              <ContentImage src={blog.coverImageUrl} width="360" height="225" />
              <h3><Link to={`/journal/${encodeURIComponent(blog.slug)}`}>{blog.title}</Link></h3>
              <p>{blog.summary}</p>
            </article>
          ))}
        </div>
        )}
      </section>
    </section>
  );
}
