import { useEffect, useState } from 'react';

export function useScrolled(threshold = 24, forceScrolled = false): boolean {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > threshold || forceScrolled);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [threshold, forceScrolled]);

  return scrolled;
}
