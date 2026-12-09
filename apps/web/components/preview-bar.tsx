import { draftMode } from 'next/headers';
import { uiText } from '@/lib/ui-text';
import styles from './preview-bar.module.css';

/** Fixed "Preview mode · Exit" bar, shown only while draft mode is on. */
export async function PreviewBar() {
  const { isEnabled } = await draftMode();
  if (!isEnabled) return null;
  return (
    <aside className={styles.bar} aria-label={uiText.previewMode}>
      <span>{uiText.previewMode}</span>
      <span aria-hidden='true'>·</span>
      {/* A form, not a link: links are prefetched, which would end preview by itself. */}
      <form action='/api/preview/exit' method='post'>
        <button type='submit' className={styles.exit}>
          {uiText.exitPreview}
        </button>
      </form>
    </aside>
  );
}
