'use client';

import { useTheme } from 'next-themes';
import { Toaster as Sonner, type ToasterProps } from 'sonner';

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = 'system' } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps['theme']}
      className='toaster group'
      style={
        {
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)'
        } as React.CSSProperties
      }
      position='top-center'
      toastOptions={{
        // The icon sits at the top left, beside the title, not centred down a toast with a
        // description. Important: sonner's own styles are unlayered, so they beat utilities.
        classNames: { icon: 'self-start! mt-0.5!' }
      }}
      {...props}
    />
  );
};

export { Toaster };
