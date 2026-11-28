import { useEffect, useRef, useState } from 'react';
import { X, ChevronLeft, ChevronRight, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { imageUrl } from '../services/images';
export default function ImageLightbox({ images, index, onChange, title, open, onClose }) {
  const dialog = useRef(),
    canvas = useRef(),
    drag = useRef(),
    [zoom, setZoom] = useState(1),
    [pan, setPan] = useState({ x: 0, y: 0 });
  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [index, open]);
  useEffect(() => {
    if (open) {
      dialog.current?.showModal();
      const previous = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        dialog.current?.close();
        document.body.style.overflow = previous;
      };
    }
    dialog.current?.close();
  }, [open]);
  const changeZoom = (value) => {
    setZoom(Math.max(1, Math.min(3, value)));
    setPan({ x: 0, y: 0 });
  };
  const step = (n) => onChange((index + n + images.length) % images.length);
  function keys(e) {
    if (e.key === 'ArrowLeft' && images.length > 1) {
      e.preventDefault();
      step(-1);
    }
    if (e.key === 'ArrowRight' && images.length > 1) {
      e.preventDefault();
      step(1);
    }
    if (['+', '='].includes(e.key)) {
      e.preventDefault();
      changeZoom(zoom + 0.5);
    }
    if (e.key === '-') {
      e.preventDefault();
      changeZoom(zoom - 0.5);
    }
    if (e.key === '0') {
      e.preventDefault();
      changeZoom(1);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="image-lightbox"
      aria-labelledby="lightbox-title"
      onKeyDown={keys}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <header>
        <div>
          <h2 id="lightbox-title">{title}</h2>
          <p>
            Photo {index + 1} of {images.length}
            {zoom > 1 ? ' · Drag to explore' : ''}
          </p>
        </div>
        <div className="lightbox-tools">
          <button
            aria-label="Zoom out"
            disabled={zoom === 1}
            onClick={() => changeZoom(zoom - 0.5)}
          >
            <ZoomOut size={19} />
          </button>
          <span aria-label="Zoom level">{zoom * 100}%</span>
          <button aria-label="Zoom in" disabled={zoom === 3} onClick={() => changeZoom(zoom + 0.5)}>
            <ZoomIn size={19} />
          </button>
          <button aria-label="Reset zoom" disabled={zoom === 1} onClick={() => changeZoom(1)}>
            <RotateCcw size={18} />
          </button>
          <button className="lightbox-close" aria-label="Close image viewer" onClick={onClose}>
            <X size={23} />
          </button>
        </div>
      </header>
      <div
        className={'lightbox-canvas ' + (zoom > 1 ? 'is-zoomed' : '')}
        ref={canvas}
        onDoubleClick={() => changeZoom(zoom === 1 ? 2 : 1)}
        onPointerDown={(e) => {
          if (zoom <= 1) return;
          drag.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const rect = canvas.current.getBoundingClientRect(),
            limitX = (rect.width * (zoom - 1)) / 2,
            limitY = (rect.height * (zoom - 1)) / 2;
          setPan({
            x: Math.max(-limitX, Math.min(limitX, e.clientX - drag.current.x)),
            y: Math.max(-limitY, Math.min(limitY, e.clientY - drag.current.y)),
          });
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
      >
        <img
          key={images[index]}
          src={imageUrl(images[index])}
          alt={`${title}, photo ${index + 1}`}
          draggable="false"
          style={{ transform: `translate(${pan.x}px,${pan.y}px) scale(${zoom})` }}
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = '/vehicle-placeholder.svg';
          }}
        />
      </div>
      {images.length > 1 && (
        <>
          <button
            className="lightbox-previous"
            aria-label="Previous photo"
            onClick={() => step(-1)}
          >
            <ChevronLeft size={28} />
          </button>
          <button className="lightbox-next" aria-label="Next photo" onClick={() => step(1)}>
            <ChevronRight size={28} />
          </button>
          <div className="lightbox-thumbnails">
            {images.map((src, i) => (
              <button
                key={i}
                aria-label={'Show photo ' + (i + 1)}
                aria-pressed={index === i}
                onClick={() => onChange(i)}
              >
                <img src={imageUrl(src)} alt="" loading="lazy" />
              </button>
            ))}
          </div>
        </>
      )}
      <p className="lightbox-hint">Arrow keys to browse · + / − to zoom · Esc to close</p>
    </dialog>
  );
}
