/**
 * SEO Component
 * 
 * Dynamically applies SEO meta tags to the document head.
 * Updates meta tags, Open Graph, Twitter Card, and document title.
 */

import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

interface SEOProps {
  title?: string;
  description?: string;
  image?: string;
  noindex?: boolean;
}

export function SEO({ title, description, image, noindex = false }: SEOProps) {
  const location = useLocation();

  useEffect(() => {
    const isArabic = /[\u0600-\u06FF]/.test(title ?? '');
    const siteName = isArabic ? 'رحلة المعرفة بمهارات المستقبل' : 'رحلة المعرفة بمهارات المستقبل';
    const metaTitle = title ? `${siteName} | ${title}` : siteName;
    const metaDescription = description || 'منصة رحلة المعرفة بمهارات المستقبل لإدارة التعلم — للمشرفين والمنسقين والميسرين والطلاب.';
    const ogImage = image || '';

    // Update document title
    document.title = metaTitle.length > 70 ? metaTitle.substring(0, 67) + '...' : metaTitle;

    // Helper function to update or create meta tag
    const updateMetaTag = (property: string, content: string, isProperty = false) => {
      const selector = isProperty ? `meta[property="${property}"]` : `meta[name="${property}"]`;
      let meta = document.querySelector(selector) as HTMLMetaElement;
      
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

    // Helper function to update or create link tag
    const updateLinkTag = (rel: string, href: string) => {
      let link = document.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement;
      
      if (!link) {
        link = document.createElement('link');
        link.setAttribute('rel', rel);
        document.head.appendChild(link);
      }
      
      link.setAttribute('href', href);
    };

    // Update meta tags
    if (metaDescription) {
      updateMetaTag('description', metaDescription);
    }

    // Update Open Graph tags
    updateMetaTag('og:title', metaTitle, true);
    if (metaDescription) {
      updateMetaTag('og:description', metaDescription, true);
    }
    if (ogImage) {
      updateMetaTag('og:image', ogImage, true);
    }
    updateMetaTag('og:type', 'website', true);
    updateMetaTag('og:url', window.location.href, true);
    updateMetaTag('og:site_name', siteName, true);

    // Update Twitter Card tags
    updateMetaTag('twitter:card', 'summary_large_image');
    updateMetaTag('twitter:title', metaTitle);
    if (metaDescription) {
      updateMetaTag('twitter:description', metaDescription);
    }
    if (ogImage) {
      updateMetaTag('twitter:image', ogImage);
    }

    // Update noindex
    if (noindex) {
      updateMetaTag('robots', 'noindex, nofollow');
    } else {
      const robots = document.querySelector('meta[name="robots"]');
      if (robots) {
        robots.remove();
      }
    }
  }, [location, title, description, image, noindex]);

  return null; // This component doesn't render anything
}
