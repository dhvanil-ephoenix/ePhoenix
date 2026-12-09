import Script from 'next/script';
import type { SiteAnalytics } from '@/lib/site-data';

/**
 * GA4 and/or GTM, loaded after the page is interactive. Rendered only on the production deployment
 * and only with ids that passed their format check, so nothing else can reach a script.
 */
export function Analytics({ analytics, enabled }: { analytics: SiteAnalytics; enabled: boolean }) {
  if (!enabled) return null;
  const { ga4Id, gtmId } = analytics;
  return (
    <>
      {ga4Id ? (
        <>
          <Script
            id='ga4-src'
            src={`https://www.googletagmanager.com/gtag/js?id=${ga4Id}`}
            strategy='afterInteractive'
          />
          <Script id='ga4-init' strategy='afterInteractive'>
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${ga4Id}');`}
          </Script>
        </>
      ) : null}
      {gtmId ? (
        <Script id='gtm' strategy='afterInteractive'>
          {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtmId}');`}
        </Script>
      ) : null}
    </>
  );
}
