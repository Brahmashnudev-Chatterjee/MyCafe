import { useEffect, useState } from "react";
import { apiRequest } from "../../api";
import ContentImage from "../../components/ContentImage";
import { useNotifications } from "../../context/NotificationContext";

const emptyBlog = { title: "", slug: "", summary: "", content: "", coverImageUrl: null, isPublished: false };

function makeSlug(value) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export default function Blogs() {
  const { notify } = useNotifications();
  const [blogs, setBlogs] = useState([]);
  const [form, setForm] = useState(emptyBlog);
  const [editingId, setEditingId] = useState(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    const { blogs: items } = await apiRequest("/admin/blogs");
    setBlogs(items);
  }

  useEffect(() => { load().catch((error) => setMessage(error.message)).finally(() => setLoading(false)); }, []);

  function updateTitle(title) {
    setForm((current) => ({ ...current, title, slug: editingId ? current.slug : makeSlug(title) }));
  }

  async function submit(event) {
    event.preventDefault();
    setMessage("");
    try {
      await apiRequest(editingId ? `/admin/blogs/${editingId}` : "/admin/blogs", {
        method: editingId ? "PATCH" : "POST",
        body: JSON.stringify({ ...form, coverImageUrl: form.coverImageUrl || null })
      });
      setForm(emptyBlog);
      setEditingId(null);
      notify("Journal post saved.");
      await load();
    } catch (error) {
      setMessage(error.message);
    }
  }

  function edit(blog) {
    setEditingId(blog._id);
    setForm({
      title: blog.title,
      slug: blog.slug,
      summary: blog.summary,
      content: blog.content,
      coverImageUrl: blog.coverImageUrl || null,
      isPublished: blog.isPublished
    });
  }

  async function remove(blog) {
    if (!window.confirm(`Delete "${blog.title}"?`)) return;
    try {
      await apiRequest(`/admin/blogs/${blog._id}`, { method: "DELETE" });
      notify("Journal post deleted.");
      await load();
    } catch (error) {
      setMessage(error.message);
    }
  }

  return (
    <main className="operations-page">
      <h1>Journal posts</h1><p className="page-intro">Write drafts and publish posts to the public journal.</p>
      {message && <p role="alert" className="notice">{message}</p>}
      <form className="blog-editor" onSubmit={submit}>
        <h2>{editingId ? "Edit post" : "Write a post"}</h2>
        <label>Title<input value={form.title} onChange={(event) => updateTitle(event.target.value)} required maxLength="160" /></label>
        <label>URL slug<input value={form.slug} onChange={(event) => setForm({ ...form, slug: event.target.value })} required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" /></label>
        <label>Summary<textarea rows="2" value={form.summary} onChange={(event) => setForm({ ...form, summary: event.target.value })} required maxLength="500" /></label>
        <label>Content<textarea rows="8" value={form.content} onChange={(event) => setForm({ ...form, content: event.target.value })} required /></label>
        <label>Cover image URL (HTTPS)<input type="url" value={form.coverImageUrl || ""} onChange={(event) => setForm({ ...form, coverImageUrl: event.target.value || null })} /></label>
        <label className="checkbox-label"><input type="checkbox" checked={form.isPublished} onChange={(event) => setForm({ ...form, isPublished: event.target.checked })} /> Publish now</label>
        <div><button type="submit">{editingId ? "Save post" : "Create post"}</button>{editingId && <button type="button" onClick={() => { setEditingId(null); setForm(emptyBlog); }}>Cancel</button>}</div>
      </form>

      <h2>Posts</h2>
      {loading ? <p className="empty-state">Loading posts…</p> : blogs.length === 0 ? <p className="empty-state">No journal posts yet.</p> : <div className="cms-list">{blogs.map((blog) => <article key={blog._id}>
        <ContentImage src={blog.coverImageUrl} />
        <div><h3>{blog.title}</h3><p>/{blog.slug}, {blog.isPublished ? "Published" : "Draft"}</p><p>{blog.summary}</p></div>
        <button type="button" onClick={() => edit(blog)}>Edit</button><button type="button" onClick={() => remove(blog)}>Delete</button>
      </article>)}</div>}
    </main>
  );
}
