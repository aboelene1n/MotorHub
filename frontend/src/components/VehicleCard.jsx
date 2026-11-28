import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { browseOrigin, saveBrowsePosition } from '../services/browsePosition';
import SmoothLink from './SmoothLink';
import ProgressiveImage from './ProgressiveImage';
import { imageUrl } from '../services/images';
import FavoriteButton from './FavoriteButton';
import { Gauge, Fuel, Settings2, MapPin, ArrowUpRight } from 'lucide-react';

export default function VehicleCard({ vehicle }) {
  const location = useLocation(),
    origin = browseOrigin(location);
  const [preview, setPreview] = useState(false),
    [loadPreview, setLoadPreview] = useState(false),
    [previewReady, setPreviewReady] = useState(false);
  const second = vehicle.images?.[1],
    showSecond = !!second && preview && previewReady;
  const openPreview = () => {
    if (second) {
      setLoadPreview(true);
      setPreview(true);
    }
  };
  const saveOrigin = () => {
    if (origin) saveBrowsePosition(origin.key, origin.url);
  };
  const image = vehicle.images?.[0] || '/vehicle-placeholder.svg';

  const isRental = vehicle.listingType === 'Rent';

  const formattedPrice = Number(vehicle.price || 0).toLocaleString('en-US');

  return (
    <article
      className="vehicle-card"
      onFocusCapture={openPreview}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setPreview(false);
      }}
    >
      <div
        className={'vehicle-image ' + (showSecond ? 'is-previewing' : '')}
        onMouseEnter={openPreview}
        onMouseLeave={() => setPreview(false)}
      >
        <SmoothLink
          to={`/cars/${vehicle._id}`}
          state={origin ? { browseFrom: origin } : undefined}
          onClick={saveOrigin}
          className="vehicle-photo-link"
          aria-label={`View photos and details of ${vehicle.title || 'vehicle'}`}
        >
          <div className="vehicle-preview-primary" aria-hidden={showSecond}>
            <ProgressiveImage
              src={imageUrl(image)}
              alt={`${vehicle.year || ''} ${vehicle.title || 'Vehicle'}`}
            />
          </div>
          {second && loadPreview && (
            <img
              className="vehicle-preview-secondary"
              aria-hidden={!showSecond}
              src={imageUrl(second)}
              alt={vehicle.title + ' — second photo'}
              onLoad={() => setPreviewReady(true)}
              onError={() => setPreviewReady(false)}
            />
          )}
          {vehicle.images?.length > 1 && (
            <div
              className="vehicle-photo-dots"
              role="img"
              aria-label={'Photo ' + (showSecond ? 2 : 1) + ' of ' + vehicle.images.length}
            >
              {vehicle.images.map((_, i) => (
                <span key={i} className={i === (showSecond ? 1 : 0) ? 'is-active' : ''} />
              ))}
            </div>
          )}
          <div className="vehicle-image-shade" />
        </SmoothLink>

        <span className={`vehicle-type ${isRental ? 'rental' : 'sale'}`}>
          <span className="vehicle-type-dot" />
          {isRental ? 'For Rent' : 'For Sale'}
        </span>

        <FavoriteButton vehicleId={vehicle._id} />

        {vehicle.condition && <span className="vehicle-condition">{vehicle.condition}</span>}
      </div>

      <div className="vehicle-content">
        <div className="vehicle-heading">
          <div>
            <p className="vehicle-year">{vehicle.year || 'Year unavailable'}</p>
            <h3>
              <SmoothLink
                to={`/cars/${vehicle._id}`}
                state={origin ? { browseFrom: origin } : undefined}
                onClick={saveOrigin}
              >
                {vehicle.title || 'Untitled Vehicle'}
              </SmoothLink>
            </h3>
          </div>

          <SmoothLink
            to={`/cars/${vehicle._id}`}
            state={origin ? { browseFrom: origin } : undefined}
            onClick={saveOrigin}
            className="vehicle-arrow"
            aria-label={`View ${vehicle.title || 'vehicle'} details`}
          >
            <ArrowUpRight size={19} />
          </SmoothLink>
        </div>

        <div className="vehicle-specs">
          <span>
            <Gauge size={15} />
            {vehicle.mileage != null
              ? `${Number(vehicle.mileage).toLocaleString('en-US')} km`
              : 'Mileage N/A'}
          </span>

          <span>
            <Fuel size={15} />
            {vehicle.fuelType || 'Fuel N/A'}
          </span>

          <span>
            <Settings2 size={15} />
            {vehicle.transmission || 'Transmission N/A'}
          </span>
        </div>

        <div className="vehicle-location">
          <MapPin size={15} />
          <span>{vehicle.governorate || vehicle.location || 'Location not specified'}</span>
        </div>

        <div className="vehicle-footer">
          <div className="vehicle-price">
            <small>{isRental ? 'DAILY RATE' : 'ASKING PRICE'}</small>
            <strong>
              <span>EGP</span> {formattedPrice}
              {isRental && <em>/ day</em>}
            </strong>
          </div>

          <SmoothLink
            to={`/cars/${vehicle._id}`}
            state={origin ? { browseFrom: origin } : undefined}
            onClick={saveOrigin}
            className="vehicle-details-btn"
          >
            View Details
          </SmoothLink>
        </div>
      </div>
    </article>
  );
}
