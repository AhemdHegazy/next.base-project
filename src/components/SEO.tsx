import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

interface SEOProps {
  title?: string;
  description?: string;
  image?: string;
  noindex?: boolean;
}

const SITE_NAME = 'Rigid ERP';
const DEFAULT_TITLE = `${SITE_NAME} | RIGID Engineering Consultants`;
const DEFAULT_DESCRIPTION =
  'Rigid ERP is the in-house platform for RIGID Engineering Consultants, unifying employee management, timesheets, projects, attendance, payroll, and reporting.';
const DEFAULT_IMAGE = '/assets/brand/projects/bim-engineering.png';
const DEFAULT_IMAGE_ALT =
  'Engineer reviewing a BIM model for RIGID Engineering Consultants';

function toAbsoluteUrl(value: string) {
  return new URL(value, window.location.origin).toString();
}

export function SEO({ title, description, image, noindex = false }: SEOProps) {
  const location = useLocation();

  useEffect(() => {
    const pageUrl = window.location.href;
    const metaTitle = title ? `${title} | ${SITE_NAME}` : DEFAULT_TITLE;
    const metaDescription = description || DEFAULT_DESCRIPTION;
    const ogImage = toAbsoluteUrl(image || DEFAULT_IMAGE);

    if (title) {
      document.title = metaTitle.length > 60 ? `${metaTitle.substring(0, 57)}...` : metaTitle;
    }

    const updateMetaTag = (property: string, content: string, isProperty = false) => {
      const selector = isProperty
        ? `meta[property="${property}"]`
        : `meta[name="${property}"]`;

      let meta = document.querySelector(selector) as HTMLMetaElement | null;

      if (!meta) {
        meta = document.createElement('meta');

        if (isProperty) {
          meta.setAttribute('property', property);
        } else {
          meta.setAttribute('name', property);
        }

        document.head.appendChild(meta);
      }

      meta.setAttribute('content', content);
    };

    const updateLinkTag = (rel: string, href: string) => {
      let link = document.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;

      if (!link) {
        link = document.createElement('link');
        link.setAttribute('rel', rel);
        document.head.appendChild(link);
      }

      link.setAttribute('href', href);
    };

    updateMetaTag('description', metaDescription);
    updateMetaTag('author', 'RIGID Engineering Consultants');

    updateMetaTag('og:title', metaTitle, true);
    updateMetaTag('og:description', metaDescription, true);
    updateMetaTag('og:image', ogImage, true);
    updateMetaTag('og:image:alt', DEFAULT_IMAGE_ALT, true);
    updateMetaTag('og:type', 'website', true);
    updateMetaTag('og:url', pageUrl, true);
    updateMetaTag('og:site_name', SITE_NAME, true);
    updateMetaTag('og:locale', 'en_US', true);

    updateMetaTag('twitter:card', 'summary_large_image');
    updateMetaTag('twitter:title', metaTitle);
    updateMetaTag('twitter:description', metaDescription);
    updateMetaTag('twitter:image', ogImage);
    updateMetaTag('twitter:image:alt', DEFAULT_IMAGE_ALT);

    updateLinkTag('canonical', pageUrl);

    if (noindex) {
      updateMetaTag('robots', 'noindex, nofollow');
    } else {
      const robots = document.querySelector('meta[name="robots"]');
      if (robots) {
        robots.remove();
      }
    }
  }, [location, title, description, image, noindex]);

  return null;
}
