import { useEffect, useRef, useState } from 'react';
export default function ProgressiveImage({ src, alt, loading = 'lazy' }) {
  const [ready, setReady] = useState(false),
    [failed, setFailed] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    setFailed(false);
    setReady(!!ref.current?.complete && ref.current.naturalWidth > 0);
  }, [src]);
  return (
    <>
      <span aria-hidden="true" className={'image-placeholder ' + (ready ? 'is-ready' : '')} />
      <img
        ref={ref}
        src={failed ? '/vehicle-placeholder.svg' : src}
        alt={alt}
        loading={loading}
        decoding="async"
        className={'progressive-image ' + (ready ? 'is-ready' : '')}
        onLoad={() => setReady(true)}
        onError={() => {
          if (!failed) setFailed(true);
          else setReady(true);
        }}
      />
    </>
  );
}
