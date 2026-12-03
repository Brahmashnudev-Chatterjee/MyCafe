import { useState } from "react";

export default function ContentImage({ src, alt = "", ...props }) {
  const [failedSource, setFailedSource] = useState(null);
  if (!src || src === failedSource) return null;

  return <img src={src} alt={alt} loading="lazy" decoding="async" onError={() => setFailedSource(src)} {...props} />;
}
