import { useSystem } from '../store/system';
import { useViewport } from '../useViewport';

export function Wallpaper({ onClick }: { onClick?: () => void }) {
  const id = useSystem((s) => s.wallpaper);
  const { w } = useViewport();
  const src = `${import.meta.env.BASE_URL}wallpapers/${id}${w <= 900 ? '-sm' : ''}.webp`;
  return <div className="wallpaper" style={{ backgroundImage: `url(${src})` }} onClick={onClick} aria-hidden="true" />;
}
