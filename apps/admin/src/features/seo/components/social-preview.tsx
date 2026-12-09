import Image from 'next/image';

/** How the page looks when shared (Open Graph card). */
export function SocialPreview({
  title,
  description,
  url,
  image
}: {
  title: string;
  description: string | null;
  url: string;
  image: { url: string; alt: string; width: number; height: number } | null;
}) {
  let host = url;
  try {
    host = new URL(url).host;
  } catch {
    // Keep the raw value.
  }
  return (
    <section aria-labelledby='social-title' className='rounded-lg border p-4'>
      <h3 id='social-title' className='mb-3 text-sm font-medium'>
        Social share preview
      </h3>
      <div className='max-w-md overflow-hidden rounded-lg border'>
        <div className='bg-muted aspect-[1.91/1]'>
          {image ? (
            <Image
              src={image.url}
              alt={image.alt}
              width={image.width}
              height={image.height}
              unoptimized
              className='size-full object-cover'
            />
          ) : (
            <div className='text-muted-foreground flex size-full items-center justify-center text-sm'>
              No share image
            </div>
          )}
        </div>
        <div className='grid gap-0.5 p-3'>
          <span className='text-muted-foreground text-xs uppercase'>{host}</span>
          <span className='line-clamp-2 font-medium'>{title}</span>
          {description && (
            <span className='text-muted-foreground line-clamp-2 text-sm'>{description}</span>
          )}
        </div>
      </div>
    </section>
  );
}
