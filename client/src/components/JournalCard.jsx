import { Link } from "react-router-dom";
import ContentImage from "./ContentImage";

export default function JournalCard({ post }) {
  return (
    <article>
      <ContentImage src={post.coverImageUrl} width="360" height="225" />
      <h3><Link to={`/journal/${encodeURIComponent(post.slug)}`}>{post.title}</Link></h3>
      <p>{post.summary}</p>
    </article>
  );
}
