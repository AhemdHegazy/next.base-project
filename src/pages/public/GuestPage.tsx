import { useEffect, useState } from 'react';
import { SEO } from '@/components/SEO';
import { GuestPageView, GUEST_SITE_NAME } from '@/components/guest/GuestPageView';
import { laravelGet } from '@/integrations/laravel/client';

interface GuestPageData {
  title_ar: string | null;
  description_ar: string | null;
  image_url: string | null;
}

export default function GuestPage() {
  const [data, setData] = useState<GuestPageData | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await laravelGet<GuestPageData>('/public/guest-page');
        if (!cancelled) setData(res);
      } catch (err) {
        console.error(err);
        if (!cancelled) {
          setData({ title_ar: null, description_ar: null, image_url: null });
        }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  return (
    <>
      <SEO title={data?.title_ar ?? GUEST_SITE_NAME} description={data?.description_ar ?? undefined} />
      <GuestPageView
        title={data?.title_ar ?? null}
        description={data?.description_ar ?? null}
        imageUrl={data?.image_url ?? null}
      />
    </>
  );
}
