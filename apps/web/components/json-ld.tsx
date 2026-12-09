import { serializeJsonLd, type Graph } from '@ephoenix/seo';

/** A JSON-LD script. The serializer escapes <, >, &, U+2028 and U+2029. */
export function JsonLd({ data }: { data: Graph }) {
  return (
    <script
      type='application/ld+json'
      // Safe: serializeJsonLd escapes every character that could close the script element.
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
