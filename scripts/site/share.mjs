/** Link previews of LinkedIn, Facebook and X show no SVG: a post with an SVG hero is shared with this picture. */
export const SHARE_FALLBACK = 'images/ralf-mueller.jpg'

/** The picture of a post in link previews (og:image, twitter:image), site-relative. */
export const shareImage = (image) => (/\.svg$/i.test(image) ? SHARE_FALLBACK : image)
