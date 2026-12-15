// Responsive cover photo. Text is never baked in: it is rendered as HTML on top.
// Phones get a 3:4 crop with the dish low in frame; wider screens the 16:9 cover.
const IMG = `${import.meta.env.BASE_URL}img/`
const set = (stem, widths) => widths.map((w) => `${IMG}${stem}-${w}.webp ${w}w`).join(', ')

export function CoverPicture({ priority = false }) {
  return (
    <picture className="cover-media">
      <source media="(max-width: 720px)" type="image/webp" srcSet={set('cover-mobile', [600, 800, 1200])} sizes="100vw" />
      <source media="(max-width: 720px)" srcSet={`${IMG}cover-mobile-800.jpg`} />
      <source type="image/webp" srcSet={set('cover', [800, 1200, 1600, 2400])} sizes="100vw" />
      <img
        src={`${IMG}cover-1600.jpg`} alt="" width="1600" height="900"
        fetchPriority={priority ? 'high' : 'auto'} decoding="async"
      />
    </picture>
  )
}

export function BannerPicture({ stem, widths = [800, 1600, 2400], sizes = '100vw', alt = '' }) {
  return (
    <picture>
      <img src={`${IMG}${stem}-${widths[1]}.webp`} srcSet={set(stem, widths)} sizes={sizes} alt={alt} loading="lazy" decoding="async" />
    </picture>
  )
}

export function OfferImage({ stem, alt }) {
  return (
    <img
      src={`${IMG}${stem}-800.webp`} srcSet={set(stem, [480, 800, 1200])}
      sizes="(max-width: 640px) 100vw, (max-width: 1100px) 50vw, 380px"
      alt={alt} width="1200" height="800" loading="lazy" decoding="async"
    />
  )
}
